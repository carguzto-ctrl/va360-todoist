'use strict';
// Copia de seguridad: exportar los datos a un archivo e importarlos.
(() => {
  const { $, el, plural } = Dom;

  $('#export').addEventListener('click', () => {
    TaskScreen.saveText(); // lo que se esté escribiendo también cuenta
    const blob = new Blob([JSON.stringify(Store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `al-dia-${App.today}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  const fileInput = $('#import-file');
  $('#import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      const { count, undo } = await Store.importData(JSON.parse(await file.text()));
      App.toast(plural(count, 'tarea importada', 'tareas importadas'), undo);
    } catch (err) {
      console.error(err);
      App.toast('Ese archivo no es una copia de Al día');
    } finally {
      fileInput.value = '';
    }
  });
})();
