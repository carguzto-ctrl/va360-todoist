'use strict';
// Entrada rápida: lee lo escrito («Pagar la luz el viernes #Casa !») y crea la tarea.
const Composer = (() => {
  const { $, el } = Dom;
  const { ui } = App;
  const form = $('#composer');
  const options = form.querySelector('.composer-opts');
  const input = $('#new-title');
  const projectSelect = $('#new-project-select');
  const dueInput = $('#new-due');
  const starBtn = $('#new-star');
  let manual = {}; // lo elegido con los controles manda sobre lo escrito en el texto

  const newColor = Dom.swatches($('#new-color'), {
    auto: 'Color del proyecto',
    onchange: (value) => { manual.color = value; },
  });

  /* ---------- Controles de otros archivos ---------- */

  // { node, value() → campos para la tarea, reset(), sync(draft) }
  const fields = [];
  function addField(field) {
    fields.push(field);
    options.insertBefore(field.node, $('#new-color'));
  }

  /* ---------- Borrador ---------- */

  function reset() {
    manual = {};
    input.value = '';
    newColor.value = null;
    for (const field of fields) field.reset();
  }

  function draft() {
    const { today } = App;
    const parsed = Core.parse(input.value, {
      today,
      projects: App.data().projects,
      skip: { due: 'due' in manual, project: 'projectId' in manual, star: 'star' in manual },
    });
    const pick = (key, fromText, fallback) =>
      key in manual ? manual[key] : fromText !== undefined ? fromText : fallback;
    return Object.assign({
      title: parsed.title,
      projectId: pick('projectId', parsed.project && (parsed.project.id || null), App.currentProject()?.id || null),
      newProject: parsed.project?.name || null,
      due: pick('due', parsed.due, ui.day || (ui.view === 'today' ? today : null)),
      star: pick('star', parsed.star, false),
      color: manual.color || null,
    }, ...fields.map((field) => field.value()));
  }

  function sync() {
    const d = draft();
    ProjectSelect.fill(projectSelect, d.projectId, d.newProject);
    if (dueInput.value !== (d.due || '')) dueInput.value = d.due || '';
    starBtn.setAttribute('aria-pressed', String(d.star));
    for (const field of fields) field.sync(d);
    const hint = $('#composer-hint');
    const raw = input.value.replace(/\s+/g, ' ').trim();
    if (raw && raw !== d.title) hint.replaceChildren('Se guardará como ', el('b', {}, d.title));
    else hint.textContent = 'Puedes escribir todo en una línea: Pagar la luz el viernes #Casa !';
  }

  // Completadas no es sitio para crear tareas.
  function render() {
    form.hidden = ui.view === 'done'
      || !App.can('task.create', { projectId: App.currentProject()?.id || null });
    sync();
  }

  function write(text) {
    input.value = text;
    sync();
    input.focus();
  }

  /* ---------- Eventos ---------- */

  input.addEventListener('input', sync);
  form.addEventListener('focusin', () => form.classList.add('opened'));
  projectSelect.addEventListener('change', () => {
    if (projectSelect.value === ProjectSelect.NEW) delete manual.projectId;
    else manual.projectId = projectSelect.value || null;
    sync();
  });
  dueInput.addEventListener('change', () => {
    manual.due = dueInput.value || null;
    sync();
  });
  starBtn.addEventListener('click', () => {
    manual.star = starBtn.getAttribute('aria-pressed') !== 'true';
    sync();
  });

  function create({ newProject, ...data }) {
    if (!newProject) return Store.addTask(data);
    const project = Store.addProject({ name: newProject });
    try {
      return Store.addTask({ ...data, projectId: project.id });
    } catch (err) {
      Store.removeProject(project.id); // sin la tarea, el proyecto sobra
      throw err;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    input.focus();
    const d = draft();
    const t = d.title && App.attempt(() => create(d));
    if (!t) return; // lo escrito se queda, por si se puede corregir
    reset();
    sync();
    if (!Core.filterTasks([t], ui, App.projectsById(), App.today).length) {
      const where = [App.project(t.projectId)?.name, t.due && Core.dueLabel(t.due, App.today)].filter(Boolean);
      App.toast(`Tarea guardada${where.length ? `: ${where.join(', ')}` : ''}`);
    }
  });

  reset();
  App.addPart({ reset });

  return { input, addField, sync, reset, render, write };
})();
