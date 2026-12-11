'use strict';
// Copia de seguridad: exportar los datos a un archivo e importarlos.
(() => {
  const { $, el, plural } = Dom;
  const fileInput = $('#import-file');

  function exportCopy() {
    TaskScreen.saveText(); // lo que se esté escribiendo también cuenta
    const data = App.attempt(() => Store.exportData());
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `al-dia-${App.today}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function importCopy(file) {
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch (err) {
      console.warn(err);
      App.toast('Ese archivo no es una copia de Al día');
      return;
    }
    const result = App.attempt(() => Store.importData(raw));
    if (result) App.toast(plural(result.count, 'tarea importada', 'tareas importadas'), result.undo);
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
