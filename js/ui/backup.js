'use strict';
// Copia de seguridad: exportar los datos a un archivo e importarlos.
// Es un JSON con el estado y, en `files`, el contenido de los adjuntos: { [id]: 'data:…;base64,…' }.
(() => {
  const { $, el, plural } = Dom;
  const fileInput = $('#import-file');

  // El navegador no lee textos de más de 512 MB: con más adjuntos, la copia no se podría importar.
  const MAX_TEXT = 500e6;

  // Anuncia de vez en cuando por dónde va algo que tarda (el aviso se borra solo).
  function progress(text) {
    let last = 0;
    return (step, total) => {
      if (Date.now() - last < 3000) return;
      last = Date.now();
      App.toast(`${text} ${step} de ${total}…`);
    };
  }

  // names: los nombres de los archivos que faltan.
  function missingNotice(names) {
    if (!names.length) return null;
    return names.length === 1 ? `Falta el archivo «${names[0]}»` : `Faltan ${names.length} archivos adjuntos`;
  }
  const sentence = (...parts) => parts.filter(Boolean).join('. ');

  /* ---------- Exportar ---------- */

  const readDataURL = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  // Los archivos como trozos de JSON. Van de uno en uno y cada trozo es un Blob, para no tener en memoria
  // más de un archivo a la vez.
  async function packFiles(attachments) {
    const parts = [];
    const missing = [];
    const announce = progress('Preparando la copia: adjunto');
    let room = MAX_TEXT;
    for (const [i, { id, name }] of attachments.entries()) {
      announce(i + 1, attachments.length);
      try {
        const blob = await Store.attachmentBlob(id);
        if (!blob) throw new Error('El archivo no está en este navegador');
        const url = await readDataURL(blob.slice(0, blob.size, 'application/octet-stream'));
        if (url.length > room) throw new Error('No cabe en la copia');
        room -= url.length;
        parts.push(new Blob([parts.length ? ',' : '', '\n    ', JSON.stringify(id), ': "', url, '"']));
      } catch (err) {
        console.warn(`La copia va sin «${name}»`, err);
        missing.push(name);
      }
    }
    return { parts, missing };
  }

  async function buildCopy(data) {
    const { parts, missing } = await packFiles(data.attachments);
    const state = JSON.stringify(data, null, 2).slice(0, -2); // sin el «\n}» final: siguen los archivos
    const blob = new Blob([state, ',\n  "files": {', ...parts, '\n  }\n}'], { type: 'application/json' });
    return { blob, missing };
  }

  let exporting = false;
  async function exportCopy() {
    if (exporting) return; // ya se está preparando
    TaskScreen.saveText(); // lo que se esté escribiendo también cuenta
    const data = App.attempt(() => Store.exportData());
    if (!data) return;
    exporting = true;
    try {
      const { blob, missing } = await buildCopy(data);
      const url = URL.createObjectURL(blob);
      el('a', { href: url, download: `al-dia-${App.today}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (data.attachments.length) App.toast(sentence('Copia exportada', missingNotice(missing)));
    } catch (err) {
      console.error(err);
      App.toast('No se pudo preparar la copia: quizá no quede memoria. Prueba a cerrar otras pestañas.');
    } finally {
      exporting = false;
    }
  }

  /* ---------- Importar ---------- */

  // Blob con el contenido de un adjunto. Lanza un error si no es lo que el adjunto dice ser.
  function decode(dataURL, { size, type }) {
    const head = typeof dataURL === 'string' && dataURL.slice(0, 200).match(/^data:[^,]*;base64,/);
    if (!head) throw new Error('La copia no trae el archivo');
    if (size > Store.MAX_FILE_SIZE) throw new Error('El archivo pesa demasiado');
    const wrongSize = () => new Error('El archivo no mide lo que debería');
    const CHUNK = 1024 * 1024; // múltiplo de 4: en base64 cada trozo se entiende por separado
    const bytes = new Uint8Array(size);
    let at = 0;
    for (let i = head[0].length; i < dataURL.length; i += CHUNK) {
      const text = atob(dataURL.slice(i, i + CHUNK));
      if (at + text.length > size) throw wrongSize();
      for (let j = 0; j < text.length; j++) bytes[at++] = text.charCodeAt(j);
    }
    if (at !== size) throw wrongSize();
    return new Blob([bytes], { type });
  }

  // Guarda los archivos de los adjuntos recién importados (los datos van antes: así la limpieza de archivos
  // sin adjunto no se los lleva). Devuelve los nombres de los que faltan.
  async function restoreFiles(raw) {
    const ids = new Set((Array.isArray(raw.attachments) ? raw.attachments : []).map((a) => a?.id));
    const attachments = Store.state.attachments.filter((a) => ids.has(a.id));
    if (!attachments.length) return [];
    const contents = Object(raw.files);
    const missing = [];
    const announce = progress('Importando: adjunto');
    let stored = new Set();
    try {
      stored = new Set(await Files.keys());
    } catch (err) {
      console.warn(err); // se intentará guardarlos todos
    }
    for (const [i, attachment] of attachments.entries()) {
      const { id, name } = attachment;
      announce(i + 1, attachments.length);
      try {
        if (stored.has(id)) continue; // ya está; el contenido de un adjunto no cambia nunca
        await Files.put(id, decode(Object.hasOwn(contents, id) && contents[id], attachment));
      } catch (err) {
        console.warn(`No se pudo importar «${name}»`, err);
        missing.push(name);
      }
    }
    App.render(); // lo que esté a la vista ya puede enseñarlos
    return missing;
  }

  async function importCopy(file) {
    const notACopy = () => App.toast('Ese archivo no es una copia de Al día');
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch (err) {
      console.warn(err);
      notACopy();
      return;
    }
    // Lo mínimo que trae cualquier copia, también las de la primera versión (ver Model.clean).
    if (!Array.isArray(raw?.projects) || !Array.isArray(raw?.tasks)) {
      notACopy();
      return;
    }
    const result = App.attempt(() => Store.importData(raw));
    if (!result) return;
    const missing = await restoreFiles(raw);
    App.toast(sentence(plural(result.count, 'tarea importada', 'tareas importadas'), missingNotice(missing)), result.undo);
  }

  $('#export').addEventListener('click', exportCopy);
  $('#import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // que se pueda elegir otra vez el mismo
    if (file) importCopy(file);
  });

  App.addPart({
    render() {
      $('#export').hidden = !App.can('data.export');
      $('#import').hidden = !App.can('data.import');
    },
  });
})();
