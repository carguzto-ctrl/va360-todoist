'use strict';
// Ventana para crear, editar y eliminar un proyecto.
const ProjectDialog = (() => {
  const { $ } = Dom;
  const dialog = $('#project-dialog');
  const color = Dom.swatches($('#p-color'));
  let editing = null; // null = nuevo

  function open(id) {
    const p = id && App.project(id);
    editing = p ? id : null;
    $('#project-dialog-title').textContent = p ? 'Editar proyecto' : 'Nuevo proyecto';
    $('#p-save').textContent = p ? 'Guardar' : 'Crear proyecto';
    $('#p-delete').hidden = !p || !App.can('project.delete', p);
    $('#p-name').value = p ? p.name : '';
    color.value = p ? p.color : Store.freeColor();
    dialog.returnValue = '';
    dialog.showModal();
  }

  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    const name = $('#p-name').value.trim();
    if (!name) return;
    const data = { name, color: color.value };
    if (editing) {
      App.change(() => Store.updateProject(editing, data));
    } else {
      const project = App.attempt(() => Store.addProject(data));
      if (project) App.goTo(project.id);
    }
  });

  $('#p-delete').addEventListener('click', () => {
    const p = App.project(editing);
    dialog.close('');
    if (!p) return;
    const undo = App.attempt(() => Store.removeProject(p.id));
    if (!undo) return;
    App.goTo('all');
    App.toast(`«${p.name}» eliminado; sus tareas siguen en Todas`, () => { undo(); App.goTo(p.id); });
  });

  $('#new-project').addEventListener('click', () => open(null));
  $('#edit-project').addEventListener('click', () => open(App.ui.view));

  return { open };
})();
