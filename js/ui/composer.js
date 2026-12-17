'use strict';
// Entrada rápida: lee lo escrito («Pagar la luz el viernes #Casa @Ana !») y crea la tarea.
const Composer = (() => {
  const { $, el } = Dom;
  const { ui } = App;
  const form = $('#composer');
  const options = form.querySelector('.composer-opts');
  const input = $('#new-title');
  const projectSelect = $('#new-project-select');
  const dueInput = $('#new-due');
  const starBtn = $('#new-star');
  const notice = el('p', { class: 'composer-notice', role: 'status' });
  $('#composer-hint').after(notice);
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

  /* ---------- A quién se le puede asignar ---------- */

  const namedIn = (list, id) => list.some((u) => u.id === id);

  // En un proyecto que se va a crear: quien lo crea y los Admin, que son quienes lo verán.
  function assignable({ projectId, newProject }) {
    if (!newProject) return Store.assignableUsers({ projectId });
    return Store.assignableUsers().filter((u) => u.id === ui.me || u.role === 'admin');
  }

  function refusal(userId, { projectId, newProject }) {
    const project = newProject || App.project(projectId)?.name;
    const why = project && namedIn(Store.assignableUsers(), userId) ? `no ve «${project}»` : 'no puede tener tareas';
    return `${Store.user(userId)?.name ?? 'Esa persona'} ${why}`;
  }

  /* ---------- Borrador ---------- */

  // Lo elegido con un control cuyo estado no guarda el propio control, p. ej. { assigneeId }.
  function choose(patch) {
    Object.assign(manual, patch);
    sync();
  }

  function reset() {
    manual = {};
    input.value = '';
    newColor.value = null;
    for (const field of fields) field.reset();
  }

  // Los datos de la tarea, y además newProject (nombre del proyecto que hay que crear) y refused: la persona
  // pedida a la que no se le puede asignar, { userId, reason }, o null.
  function draft() {
    const { today } = App;
    const read = (users) => Core.parse(input.value, {
      today,
      projects: App.data().projects,
      users,
      me: ui.me,
      skip: { due: 'due' in manual, project: 'projectId' in manual, star: 'star' in manual, assignee: 'assigneeId' in manual },
    });
    const pick = (key, fromText, fallback) =>
      key in manual ? manual[key] : fromText !== undefined ? fromText : fallback;

    // @nombre se busca entre quienes pueden tener la tarea; si no, entre todos, para avisar de por qué no.
    const anyone = read(App.data().users.filter((u) => u.active));
    const place = {
      projectId: pick('projectId', anyone.project && (anyone.project.id || null), App.currentProject()?.id || null),
      newProject: anyone.project?.name || null,
    };
    const candidates = assignable(place);
    const parsed = read(candidates); // si nombra a alguien que no puede tenerla, el @nombre se queda en el título
    let assigneeId = pick('assigneeId', parsed.assigneeId ?? anyone.assigneeId, ui.view === 'mine' ? ui.me : null);
    let refused = null;
    if (assigneeId && !namedIn(candidates, assigneeId)) {
      refused = { userId: assigneeId, reason: refusal(assigneeId, place) };
      assigneeId = null;
    }

    return Object.assign({
      title: parsed.title,
      ...place,
      assigneeId,
      refused,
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
    const warning = d.refused ? `${d.refused.reason}: la tarea quedará sin asignar.` : '';
    if (notice.textContent !== warning) notice.textContent = warning; // que no se lea en voz alta a cada tecla
    const hint = $('#composer-hint');
    const raw = input.value.replace(/\s+/g, ' ').trim();
    if (raw && raw !== d.title) hint.replaceChildren('Se guardará como ', el('b', {}, d.title));
    else hint.textContent = `Puedes escribir todo en una línea: Pagar la luz el viernes #Casa ${ui.me ? '@yo ' : ''}!`;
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

  function create({ newProject, refused, ...data }) {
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
    // Se avisa si no se pudo asignar o si la tarea no se verá en esta vista (y entonces, dónde está).
    const hidden = !Core.filterTasks([t], ui, App.projectsById(), App.today).length;
    if (!hidden && !d.refused) return;
    const where = hidden ? [
      App.project(t.projectId)?.name, Store.user(t.assigneeId)?.name, t.due && Core.dueLabel(t.due, App.today),
    ].filter(Boolean) : [];
    const saved = `Tarea guardada${d.refused ? ' sin asignar' : ''}${where.length ? `: ${where.join(', ')}` : ''}`;
    App.toast(d.refused ? `${saved}. ${d.refused.reason}` : saved);
  });

  reset();
  App.addPart({ reset });

  return { input, addField, choose, assignable, sync, reset, render, write };
})();
