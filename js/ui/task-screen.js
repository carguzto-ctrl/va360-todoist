'use strict';
// Pantalla de una tarea. Todo se guarda solo; otros archivos añaden sus paneles con addPanel.
const TaskScreen = (() => {
  const { $, el } = Dom;
  const screen = $('#task-screen');
  const heading = $('#task-heading');
  const check = $('#task-check');
  const titleBox = $('#task-title');
  const notesBox = $('#task-notes');
  const projectBox = $('#task-project');
  const dueBox = $('#task-due');
  const quick = $('#task-quick');
  const starBox = $('#task-star');
  const color = Dom.swatches($('#task-color'), {
    auto: 'Color del proyecto',
    onchange: (value) => save({ color: value }),
  });

  let openId = null;
  const current = () => App.task(openId);

  /* ---------- Paneles ---------- */

  // { id, title, order?, aside?, mount(taskId) → { node, update(), save?(), destroy?() } o null }
  // save(): guardar ya lo que se esté escribiendo.
  const panels = [];
  let mounted = []; // los de la tarea abierta

  function addPanel(panel) {
    panels.push({ order: 0, ...panel });
    panels.sort((a, b) => a.order - b.order);
  }

  function mountPanels() {
    for (const { id, title, aside, mount } of panels) {
      const panel = mount(openId);
      if (!panel) continue;
      mounted.push(panel);
      const titleId = `panel-${id}`;
      $(aside ? '#task-aside' : '#task-panels').append(
        el('section', { class: 'panel', 'data-panel': id, 'aria-labelledby': titleId },
          el('h3', { class: 'panel-title', id: titleId }, title), panel.node));
    }
  }

  function unmountPanels() {
    for (const panel of mounted) panel.destroy?.();
    mounted = [];
    $('#task-aside').replaceChildren();
    $('#task-panels').replaceChildren();
  }

  /* ---------- Guardado automático ---------- */

  function save(changes) {
    const t = current();
    if (!t || !App.can('task.edit', t)) return;
    const changed = Object.entries(changes).filter(([key, value]) => t[key] !== value);
    if (!changed.length) return;
    const result = App.change(() => Store.updateTask(t.id, Object.fromEntries(changed)));
    // Sin proyecto, una tarea solo la ven quien la creó, la persona asignada y los Admin. El router
    // vuelve a la lista; que se pueda deshacer.
    if (result && !App.task(t.id)) {
      App.toast(`Ya no ves «${t.title}»: sin proyecto, solo la ven quien la creó, la persona asignada y los Admin`, result.undo);
    }
  }

  // Título y notas se guardan al salir del campo o tras una pausa al escribir.
  const PAUSE = 600;
  const dirty = new Set(); // campos con algo escrito sin guardar
  let timer;

  // Guarda ya lo que esté a medio escribir.
  function saveText() {
    clearTimeout(timer);
    const changes = {};
    const title = titleBox.value.replace(/\s+/g, ' ').trim();
    if (dirty.has(titleBox) && title) changes.title = title; // vacío: se queda el anterior
    if (dirty.has(notesBox)) changes.notes = notesBox.value.trim();
    dirty.clear();
    save(changes);
    for (const panel of mounted) panel.save?.();
  }

  for (const box of [titleBox, notesBox]) {
    box.addEventListener('input', () => {
      dirty.add(box);
      clearTimeout(timer);
      timer = setTimeout(() => Dom.afterPress(saveText), PAUSE);
    });
  }
  screen.addEventListener('focusout', () => Dom.afterPress(() => {
    saveText();
    if (current()) fillFields();
  }));
  window.addEventListener('pagehide', saveText);
  document.addEventListener('visibilitychange', () => document.hidden && saveText());

  /* ---------- Dibujo ---------- */

  // Lo que se está escribiendo no se toca, aunque los datos cambien por fuera.
  const busy = (field) => field === document.activeElement || dirty.has(field);
  function put(field, value) {
    if (!busy(field) && field.value !== value) field.value = value;
  }

  function fillFields() {
    const t = current();
    const project = App.project(t.projectId);
    const editable = App.can('task.edit', t);

    put(titleBox, t.title);
    put(notesBox, t.notes);
    put(dueBox, t.due || '');
    if (!busy(projectBox)) ProjectSelect.fill(projectBox, t.projectId);
    color.value = t.color;
    starBox.checked = t.star;
    check.setAttribute('aria-checked', String(Boolean(t.done)));
    heading.dataset.color = t.color || project?.color || '';
    heading.classList.toggle('done', Boolean(t.done));
    $('#task-project-mark').replaceChildren(...(project ? [ProjectMark.mark(project)] : []));

    const colors = $('#task-color').querySelectorAll('input');
    for (const field of [check, titleBox, notesBox, projectBox, dueBox, starBox, ...colors]) field.disabled = !editable;
    quick.hidden = $('#task-hint').hidden = !editable;
    $('#task-delete').hidden = !editable || !App.can('task.delete', t);

    screen.setAttribute('aria-label', `Tarea: ${t.title}`);
    document.title = `${t.title} · Al día`;
  }

  /* ---------- La pantalla ---------- */

  function show(id) {
    if (!App.task(id)) return false;
    openId = id;
    mountPanels();
    update();
    screen.focus({ preventScroll: true });
  }

  function update() {
    if (!current()) return false;
    fillFields();
    for (const panel of mounted) panel.update();
  }

  function hide() {
    saveText();
    unmountPanels();
    openId = null;
    // Ningún campo se queda con el foco: se vería lo de esta tarea en la siguiente.
    if (screen.contains(document.activeElement)) document.activeElement.blur();
  }

  Router.add('tarea', { show, hide, update });
  const open = (id) => Router.go('tarea', id);

  /* ---------- Acciones ---------- */

  check.addEventListener('click', () => App.toggleDone(openId));
  projectBox.addEventListener('change', () => save({ projectId: projectBox.value || null }));
  starBox.addEventListener('change', () => save({ star: starBox.checked }));
  dueBox.addEventListener('change', () => {
    // Al teclear el año pasa por fechas como 0202-05-01, que no valen.
    if (!dueBox.value || Core.isISO(dueBox.value)) save({ due: dueBox.value || null });
  });
  titleBox.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault(); // el título es de una sola línea
    notesBox.focus();
  });

  const dates = [
    ['Hoy', () => App.today],
    ['Mañana', () => Core.addDays(App.today, 1)],
    ['El lunes', () => Core.nextWeekday(App.today, 1)],
    ['En una semana', () => Core.addDays(App.today, 7)],
    ['Sin fecha', () => null],
  ];
  quick.append(...dates.map(([label, date]) =>
    el('button', { type: 'button', onclick: () => save({ due: date() }) }, label)));

  $('#task-delete').addEventListener('click', () => {
    saveText(); // que Deshacer la devuelva entera
    const undo = App.attempt(() => Store.removeTask(openId)); // sin la tarea, el router vuelve a la lista
    if (undo) App.toast('Tarea eliminada', undo);
  });

  $('#task-back').addEventListener('click', Router.back);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || screen.hidden) return;
    if (document.querySelector('dialog[open]') || e.target.closest('input, textarea, select')) return;
    Router.back();
  });

  return { open, addPanel, saveText };
})();
