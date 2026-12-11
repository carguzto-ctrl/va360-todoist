'use strict';
// Ventana para editar una tarea.
const TaskScreen = (() => {
  const { $, el } = Dom;
  const dialog = $('#task-dialog');
  const color = Dom.swatches($('#t-color'), { auto: 'Color del proyecto' });
  let editing = null;

  function open(id) {
    const t = App.task(id);
    if (!t) return;
    const { today } = App;
    editing = id;
    $('#t-title').value = t.title;
    $('#t-notes').value = t.notes;
    $('#t-due').value = t.due || '';
    $('#t-star').checked = t.star;
    color.value = t.color;
    ProjectSelect.fill($('#t-project'), t.projectId);
    const dates = [
      ['Hoy', today], ['Mañana', Core.addDays(today, 1)],
      ['El lunes', Core.nextWeekday(today, 1)], ['En una semana', Core.addDays(today, 7)], ['Sin fecha', ''],
    ];
    $('#t-quick').replaceChildren(...dates.map(([label, iso]) =>
      el('button', { type: 'button', onclick: () => { $('#t-due').value = iso; } }, label)));
    dialog.returnValue = '';
    dialog.showModal();
  }

  dialog.addEventListener('close', () => {
    const id = editing;
    editing = null;
    if (dialog.returnValue !== 'save' || !App.task(id)) return;
    Store.updateTask(id, {
      title: $('#t-title').value.trim() || App.task(id).title,
      notes: $('#t-notes').value.trim(),
      projectId: $('#t-project').value || null,
      due: $('#t-due').value || null,
      color: color.value,
      star: $('#t-star').checked,
    });
  });

  $('#t-delete').addEventListener('click', () => {
    const id = editing;
    dialog.close('');
    if (App.task(id)) App.toast('Tarea eliminada', Store.removeTask(id));
  });

  return { open };
})();
