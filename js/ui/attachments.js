'use strict';
// Archivos adjuntos de una tarea: su panel, el visor de imágenes y la insignia de la lista.
//
// Seguridad: un blob: abierto como página hereda el origen de la aplicación, así que un HTML o un SVG
// ajeno podría leer todos los datos. El tipo declarado no prueba nada: aquí cada blob se crea con un tipo
// elegido por nosotros (una imagen de la lista, PDF comprobado o «descargar»), nunca con el del archivo.
(() => {
  const { $, el, icon, plural } = Dom;
  const screen = $('#task-screen');

  /* ---------- Iconos ---------- */

  // Se añaden al sprite de index.html. Cada uno: [nombre, trazos, círculos [cx, cy, r]].
  const ICONS = [
    ['clip', ['M13.5 7.3l-5.6 5.6a3.4 3.4 0 0 1-4.8-4.8l5.8-5.8a2.3 2.3 0 0 1 3.2 3.2l-5.7 5.7a1.1 1.1 0 0 1-1.6-1.6l5.2-5.2']],
    ['download', ['M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10']],
    ['file', ['M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3']],
    ['file-image', ['M2 3h12v10H2zM2 11l3.5-3.5 3 3L11 8l3 3'], [[10.6, 5.6, 0.9]]],
    ['file-pdf', ['M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3M6.5 12.5v-5h1.8a1.4 1.4 0 0 1 0 2.8H6.5']],
    ['file-doc', ['M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3M5.5 7.5h5M5.5 9.7h5M5.5 11.9h3']],
    ['file-sheet', ['M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6.5 2.5v11']],
    ['file-slides', ['M1.5 2.5h13M2.5 2.5V10h11V2.5M8 10v2M5 14.5L8 12l3 2.5M5.5 7.7l2-2 1.2 1.2 1.8-1.9']],
    ['file-zip', ['M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3M6 3.5h1M7 5.5h1M6 7.5h1M6 10h2v2.5H6z']],
    ['file-audio', ['M6 12V3.5l7-1.5v8.5'], [[4.2, 12, 1.8], [11.2, 10.5, 1.8]]],
    ['file-video', ['M2 3h12v10H2zM6.5 5.5v5L10.5 8z']],
  ];
  (() => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs) => {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      return node;
    };
    const sprite = $('body > svg[hidden]') || document.body.appendChild(svg('svg', { hidden: '' }));
    for (const [name, paths, circles = []] of ICONS) {
      if (document.getElementById(`i-${name}`)) continue; // ya lo trae la página
      const symbol = svg('symbol', { id: `i-${name}`, viewBox: '0 0 16 16' });
      symbol.append(...paths.map((d) => svg('path', { d })),
        ...circles.map(([cx, cy, r]) => svg('circle', { cx, cy, r })));
      sprite.append(symbol);
    }
  })();

  /* ---------- Qué es cada archivo ---------- */

  // Las imágenes que el navegador sabe mostrar. La extensión decide si el tipo no está en la lista.
  const IMAGE_TYPES = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
    avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
  };

  // Para cada clase hay un icono #i-file-<key>; para las demás, #i-file.
  const KINDS = [
    { key: 'image', color: 'turquesa', type: /^image\//, ext: ['heic', 'heif', 'ico', 'tif', 'tiff', ...Object.keys(IMAGE_TYPES)] },
    { key: 'pdf', color: 'rojo', type: /^application\/pdf$/, ext: ['pdf'] },
    { key: 'sheet', color: 'verde', ext: ['csv', 'numbers', 'ods', 'tsv', 'xls', 'xlsm', 'xlsx'] },
    { key: 'slides', color: 'naranja', ext: ['key', 'odp', 'pps', 'ppsx', 'ppt', 'pptx'] },
    { key: 'zip', color: 'amarillo', ext: ['7z', 'bz2', 'gz', 'rar', 'tar', 'tgz', 'xz', 'zip'] },
    { key: 'audio', color: 'violeta', type: /^audio\//, ext: ['aac', 'flac', 'm4a', 'mp3', 'oga', 'ogg', 'opus', 'wav', 'wma'] },
    { key: 'video', color: 'rosa', type: /^video\//, ext: ['avi', 'm4v', 'mkv', 'mov', 'mp4', 'webm', 'wmv'] },
    { key: 'doc', color: 'azul', ext: ['doc', 'docx', 'md', 'odt', 'pages', 'rtf', 'txt'] },
  ];
  const OTHER = { key: null, color: 'gris' };

  const extension = (name) => name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const kindOf = ({ name, type }) =>
    KINDS.find((k) => k.type?.test(type)) || KINDS.find((k) => k.ext.includes(extension(name))) || OTHER;

  // Tipo con el que mostrarlo dentro de <img>, o undefined si no es una imagen que se pueda mostrar.
  const imageType = ({ name, type }) =>
    Object.values(IMAGE_TYPES).includes(type) ? type : IMAGE_TYPES[extension(name)];

  /* ---------- Textos ---------- */

  const number = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
  function sizeLabel(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    return kb < 1023.5 ? `${Math.round(kb)} KB` : `${number.format(kb / 1024)} MB`;
  }

  const moment = new Intl.DateTimeFormat('es', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const details = (a) =>
    [sizeLabel(a.size), Store.user(a.authorId)?.name, moment.format(a.created)].filter(Boolean).join(' · ');

  /* ---------- Abrir y descargar ---------- */

  async function blobOf(attachment) {
    const blob = await Store.attachmentBlob(attachment.id);
    if (!blob) throw new Error(`«${attachment.name}» no está en este navegador.`);
    return blob;
  }

  // Dirección para un <img>. La de un SVG es data: porque «Abrir imagen en una pestaña nueva» lo abriría
  // como página, y una página data: no tiene acceso a los datos de la aplicación.
  async function imageURL(attachment, blob) {
    const type = imageType(attachment);
    if (type === IMAGE_TYPES.svg) return `data:${type},${encodeURIComponent(await blob.text())}`;
    return URL.createObjectURL(blob.slice(0, blob.size, type));
  }

  // Dirección que se libera sola, cuando ya se ha usado.
  function brieflyURL(blob, type) {
    const url = URL.createObjectURL(blob.slice(0, blob.size, type));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  }

  const save = (attachment, blob) =>
    el('a', { href: brieflyURL(blob, 'application/octet-stream'), download: attachment.name }).click();

  const isPDF = async (blob) => (await blob.slice(0, 5).text()) === '%PDF-';

  // Abre la imagen o el PDF; lo demás se descarga.
  async function open(attachment) {
    if (imageType(attachment)) return viewer.show(attachment);
    const blob = await blobOf(attachment);
    if (kindOf(attachment).key === 'pdf') {
      if (!await isPDF(blob)) App.toast('No es un PDF válido: se descarga sin abrirlo');
      else if (window.open(brieflyURL(blob, 'application/pdf'), '_blank')) return;
    }
    save(attachment, blob);
  }

  const download = async (attachment) => save(attachment, await blobOf(attachment));

  /* ---------- Visor de imágenes ---------- */

  const viewer = (() => {
    const button = (iconName, label, onclick, cls = '') =>
      el('button', { type: 'button', class: `icon-btn ${cls}`, 'aria-label': label, title: label, onclick }, icon(iconName));
    const name = el('h2', { class: 'viewer-name', id: 'viewer-name' });
    const position = el('span', { class: 'viewer-position', role: 'status' });
    const stage = el('div', { class: 'viewer-stage' });
    const previous = button('back', 'Imagen anterior', () => move(-1), 'viewer-previous');
    const next = button('back', 'Imagen siguiente', () => move(1), 'viewer-next');
    const closeButton = button('x', 'Cerrar', () => dialog.close());
    closeButton.autofocus = true; // recibe el foco al abrirse
    const dialog = el('dialog', { class: 'viewer', 'aria-labelledby': 'viewer-name' },
      el('div', { class: 'viewer-bar' }, name, position,
        button('download', 'Descargar', () => App.attempt(() => download(current))), closeButton),
      stage, previous, next);
    document.body.append(dialog);

    let current = null; // el adjunto que se ve
    let url = null;

    const images = () => Store.attachmentsOf(current.taskId).filter(imageType);
    const indexOf = (list) => list.findIndex((a) => a.id === current.id);

    function clear() {
      stage.replaceChildren();
      if (url) URL.revokeObjectURL(url);
      url = null;
    }

    function move(step) {
      const list = images();
      show(list[(indexOf(list) + step + list.length) % list.length]);
    }

    // Cierra si la imagen ya no está; si no, pone al día la cuenta.
    function update() {
      if (!dialog.open) return;
      const list = images();
      const at = indexOf(list);
      if (at < 0) {
        dialog.close();
        return;
      }
      const text = list.length > 1 ? `${at + 1} de ${list.length}` : '';
      if (position.textContent !== text) position.textContent = text;
      previous.hidden = next.hidden = list.length < 2;
    }

    async function show(attachment) {
      current = attachment;
      clear();
      name.textContent = attachment.name;
      if (!dialog.open) dialog.showModal();
      update();
      const say = (text) => stage.replaceChildren(el('p', { class: 'viewer-message' }, text));
      const gone = () => current !== attachment || !dialog.open; // se cerró o se pasó a otra
      try {
        const loaded = await imageURL(attachment, await blobOf(attachment));
        if (gone()) {
          URL.revokeObjectURL(loaded);
          return;
        }
        url = loaded;
        stage.replaceChildren(el('img', {
          src: url, alt: attachment.name, draggable: 'false',
          onerror: () => gone() || say('Esta imagen no se puede mostrar, pero sí descargar.'),
        }));
      } catch (err) {
        console.error(err);
        if (!gone()) say(err.message);
      }
    }

    dialog.addEventListener('close', clear);
    dialog.addEventListener('click', (e) => {
      if (!e.target.closest('img, button, .viewer-bar')) dialog.close();
    });
    dialog.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step && images().length > 1) move(step);
    });

    return { show, update, close: () => dialog.close() };
  })();

  /* ---------- Un adjunto del panel ---------- */

  function createItem(attachment) {
    const { name } = attachment;
    const kind = kindOf(attachment);
    const action = imageType(attachment) ? 'Ver la imagen' : kind.key === 'pdf' ? 'Abrir en otra pestaña' : 'Descargar';
    const thumb = el('span', { class: 'attachment-thumb', 'data-color': kind.color },
      icon(kind.key ? `file-${kind.key}` : 'file'));
    const meta = el('span', { class: 'attachment-meta' });
    const warning = el('span', { class: 'attachment-warning', hidden: true });
    const openButton = el('button', {
      type: 'button', class: 'attachment-open', title: action,
      onclick: () => App.attempt(() => open(attachment)),
    }, thumb,
    el('span', { class: 'attachment-text' }, el('span', { class: 'attachment-name', title: name }, name), meta, warning));
    const downloadButton = el('button', {
      type: 'button', class: 'icon-btn', 'aria-label': `Descargar ${name}`, title: 'Descargar',
      onclick: () => App.attempt(() => download(attachment)),
    }, icon('download'));
    const removeButton = el('button', {
      type: 'button', class: 'icon-btn attachment-remove', 'aria-label': `Eliminar ${name}`, title: 'Eliminar',
      onclick: () => remove(attachment),
    }, icon('x'));
    const node = el('li', { class: 'attachment' }, openButton, downloadButton, removeButton);

    let url = null; // la de la miniatura
    let problem = ''; // por qué no se puede abrir
    let loading = false;
    let destroyed = false;

    function setProblem(text) {
      problem = text;
      if (warning.textContent !== text) warning.textContent = text;
      warning.hidden = !text;
      openButton.disabled = downloadButton.disabled = Boolean(text);
    }

    async function loadThumb(blob) {
      const loaded = await imageURL(attachment, blob);
      if (destroyed) {
        URL.revokeObjectURL(loaded);
        return;
      }
      url = loaded;
      // Si no se puede mostrar, debajo sigue el icono.
      const img = el('img', { src: url, alt: '', decoding: 'async', draggable: 'false', onerror: () => img.remove() });
      thumb.append(img);
    }

    // Busca el archivo y, si es una imagen, pone su miniatura.
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const blob = await Store.attachmentBlob(attachment.id);
        if (destroyed) return;
        setProblem(blob ? '' : 'No está en este navegador');
        if (blob && !url && imageType(attachment)) await loadThumb(blob);
      } catch (err) {
        console.error(err);
        if (!destroyed) setProblem(err.message);
      } finally {
        loading = false;
      }
    }

    return {
      attachment, node, load,
      update(editable) {
        const text = details(attachment);
        if (meta.textContent !== text) meta.textContent = text;
        removeButton.hidden = !editable;
        if (problem) load(); // quizá ya esté: al importar una copia los archivos llegan después
      },
      destroy() {
        destroyed = true;
        if (url) URL.revokeObjectURL(url);
      },
    };
  }

  function remove(attachment) {
    const row = document.activeElement.closest('.attachment');
    const neighbour = row?.nextElementSibling || row?.previousElementSibling;
    const undo = App.attempt(() => Store.removeAttachment(attachment.id));
    if (!undo) return;
    (neighbour?.querySelector('.attachment-remove') || $('.attachments-add'))?.focus(); // que no se pierda
    App.toast('Adjunto eliminado', undo);
  }

  /* ---------- Añadir archivos ---------- */

  const saving = new Map(); // id de la tarea → cuántos archivos se están guardando

  // Por qué no se admite un archivo, o null.
  function rejection({ file, folder }) {
    if (folder) return 'Es una carpeta: añade los archivos que contiene.';
    if (file.size > Store.MAX_FILE_SIZE) {
      const [size, max] = [sizeLabel(file.size), sizeLabel(Store.MAX_FILE_SIZE)];
      // Redondeado, lo que pasa por poco del máximo mediría lo mismo que el máximo.
      return size === max ? `Supera el máximo de ${max}.` : `Pesa ${size} y el máximo son ${max}.`;
    }
    return file.size ? null : 'Está vacío.';
  }

  // entries: [{ file, folder? }]. La tarea se fija aquí: guardar tarda y entre tanto se puede abrir otra.
  async function addFiles(taskId, entries) {
    if (!entries.length) return;
    const pending = (change) => {
      saving.set(taskId, (saving.get(taskId) || 0) + change);
      panel?.update();
    };
    const failures = [];
    pending(entries.length);
    for (const entry of entries) {
      try {
        const reason = rejection(entry);
        if (reason) throw new Error(reason);
        await Store.addAttachment(taskId, entry.file);
      } catch (err) {
        failures.push({ name: entry.file.name, reason: err.message });
      }
      pending(-1);
    }
    if (panel?.taskId === taskId) panel.showFailures(failures);
    else if (failures.length) {
      App.toast(plural(failures.length, 'archivo no se pudo adjuntar', 'archivos no se pudieron adjuntar'));
    }
  }

  /* ---------- El panel ---------- */

  let panel = null; // el de la tarea abierta

  function mount(taskId) {
    const items = new Map(); // id → lo que devuelve createItem
    const list = el('ul', { class: 'attachment-list' });
    const empty = el('p', { class: 'attachments-empty' }, 'Sin archivos.');
    const errors = el('div', { class: 'attachments-errors', role: 'alert' });
    const status = el('p', { class: 'attachments-status', role: 'status' });
    const input = el('input', { type: 'file', id: 'attachment-input', multiple: true, hidden: true });
    const addButton = el('button', { type: 'button', class: 'attachments-add', onclick: () => input.click() },
      icon('clip'), 'Añadir archivos');
    const add = el('div', { class: 'attachments-new' }, addButton,
      el('span', { class: 'attachments-hint' }, 'o arrástralos aquí, o pega una imagen'), input);
    const node = el('div', { class: 'attachments' }, list, empty, errors, status, add);

    // Cada archivo se busca cuando está a punto de verse: pueden ser muchos y pesar.
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        [...items.values()].find((item) => item.node === target)?.load();
      }
    }, { root: $('.main'), rootMargin: '200px' });

    input.addEventListener('change', () => {
      const entries = [...input.files].map((file) => ({ file }));
      input.value = ''; // que se pueda elegir otra vez el mismo
      addFiles(taskId, entries);
    });

    function editable() {
      const task = App.task(taskId);
      return Boolean(task) && App.can('task.edit', task);
    }

    // failures: [{ name, reason }]. Sin ninguno, quita el aviso anterior.
    function showFailures(failures) {
      if (!failures.length) {
        errors.replaceChildren();
        return;
      }
      const close = () => {
        errors.replaceChildren();
        addButton.focus();
      };
      errors.replaceChildren(
        el('div', {},
          el('p', {}, plural(failures.length, 'archivo no se pudo adjuntar:', 'archivos no se pudieron adjuntar:')),
          el('ul', {}, ...failures.map(({ name, reason }) => el('li', {}, el('strong', {}, name), ` ${reason}`)))),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Cerrar el aviso', title: 'Cerrar', onclick: close },
          icon('x')));
    }

    function addItem(attachment) {
      const item = createItem(attachment);
      items.set(attachment.id, item);
      observer.observe(item.node);
      return item;
    }

    function dropItem(item) {
      observer.unobserve(item.node);
      item.destroy();
      items.delete(item.attachment.id);
    }

    function update() {
      const attachments = Store.attachmentsOf(taskId);
      const canEdit = editable();
      const alive = new Set(attachments);
      for (const item of [...items.values()]) if (!alive.has(item.attachment)) dropItem(item);
      Dom.reconcile(list, attachments.map((a) => {
        const item = items.get(a.id) || addItem(a);
        item.update(canEdit);
        return item.node;
      }));
      const count = saving.get(taskId);
      const text = count ? `Guardando ${plural(count, 'archivo', 'archivos')}…` : '';
      if (status.textContent !== text) status.textContent = text;
      list.hidden = !attachments.length;
      empty.hidden = attachments.length > 0 || canEdit;
      add.hidden = !canEdit;
      viewer.update();
    }

    function destroy() {
      viewer.close();
      highlight(false);
      observer.disconnect();
      for (const item of items.values()) item.destroy();
      panel = null;
    }

    panel = { taskId, node, editable, showFailures, update, destroy };
    return panel;
  }

  TaskScreen.addPanel({ id: 'attachments', title: 'Adjuntos', order: 20, mount });

  /* ---------- Arrastrar y pegar ---------- */

  const accepts = () => Boolean(panel?.editable()) && !document.querySelector('dialog[open]');
  const highlight = (on) => screen.classList.toggle('file-drop', on);
  // Arrastrar una tarea de la lista no lleva 'Files'.
  const carriesFiles = (e) => Boolean(e.dataTransfer?.types.includes('Files')) && !e.defaultPrevented;
  const isDropZone = (e) => accepts() && Boolean(e.target.closest?.('.main'));

  document.addEventListener('dragover', (e) => {
    if (!carriesFiles(e)) return;
    e.preventDefault(); // en cualquier sitio: si no, al soltarlo el navegador cambia la página por el archivo
    const here = isDropZone(e);
    e.dataTransfer.dropEffect = here ? 'copy' : 'none';
    highlight(here);
  });
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) highlight(false); // salió de la ventana
  });
  document.addEventListener('drop', (e) => {
    highlight(false);
    if (!carriesFiles(e)) return;
    e.preventDefault();
    if (isDropZone(e)) addFiles(panel.taskId, droppedFiles(e.dataTransfer));
  });

  // Distingue las carpetas. Hay que leerlo todo antes de que acabe el evento.
  function droppedFiles({ items, files }) {
    const entries = [...items].filter((item) => item.kind === 'file')
      .map((item) => ({ file: item.getAsFile(), folder: item.webkitGetAsEntry?.()?.isDirectory }))
      .filter(({ file }) => file);
    return entries.length ? entries : [...files].map((file) => ({ file }));
  }

  document.addEventListener('paste', (e) => {
    const { clipboardData } = e;
    if (e.defaultPrevented || !clipboardData?.files.length || !accepts()) return;
    // Lo copiado de Word o de una hoja de cálculo es texto y además imagen: en un campo se quiere el texto.
    const writing = e.target.closest?.('input, textarea, [contenteditable]');
    if (writing && clipboardData.types.includes('text/plain')) return;
    e.preventDefault();
    addFiles(panel.taskId, [...clipboardData.files].map((file) => ({ file: withOwnName(file) })));
  });

  // Toda imagen copiada se llama image.png.
  function withOwnName(file) {
    if (file.name !== 'image.png') return file;
    const time = new Date().toTimeString().slice(0, 8).replaceAll(':', '.');
    return new File([file], `Imagen pegada ${Core.todayISO()} ${time}.png`, { type: file.type });
  }

  /* ---------- Insignia de la lista ---------- */

  List.addBadge({
    order: 20,
    key: (task) => String(Store.attachmentsOf(task.id).length),
    render(task) {
      const count = Store.attachmentsOf(task.id).length;
      if (!count) return null;
      const label = plural(count, 'archivo adjunto', 'archivos adjuntos');
      return el('span', { class: 'attachments-badge', role: 'img', 'aria-label': label, title: label },
        icon('clip'), String(count));
    },
  });
})();
