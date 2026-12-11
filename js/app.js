'use strict';
// Interfaz: dibuja el estado de Store y responde a las acciones del usuario.
(() => {
  const $ = (sel) => document.querySelector(sel);

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.filter(Boolean));
    return node;
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name, cls = 'i') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
  }
  const dot = (color) => el('span', { class: 'dot', 'data-color': color });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Deja en `parent` exactamente `nodes`, moviendo lo mínimo (conserva foco y scroll).
  function reconcile(parent, nodes) {
    const keep = new Set(nodes);
    for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
    let cursor = parent.firstElementChild;
    for (const node of nodes) {
      if (node === cursor) cursor = cursor.nextElementSibling;
      else parent.insertBefore(node, cursor);
    }
  }

  /* ---------- Estado de la interfaz ---------- */

  const UI_KEY = 'aldia:ui';
  const ui = { view: 'all', group: 'date', day: null, color: null, q: '' };
  let today = Core.todayISO();
  const PAGE = 150; // filas que se dibujan de una vez: la velocidad no depende del total de tareas
  let limit = PAGE;

  try {
    const saved = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
    if (typeof saved.view === 'string') ui.view = saved.view;
    if (['date', 'project', 'color'].includes(saved.group)) ui.group = saved.group;
  } catch (err) {
    console.warn('No se pudo recuperar la última vista', err);
  }

  function setUI(patch) {
    Object.assign(ui, patch);
    limit = PAGE;
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ view: ui.view, group: ui.group }));
    } catch (err) {
      console.warn('No se pudo recordar la vista', err);
    }
    render();
  }

  function goTo(view) {
    toggleMenu(false);
    $('#search').value = '';
    resetComposer();
    setUI({ view, day: null, color: null, q: '' });
    $('.main').scrollTop = 0;
  }

  const projectsById = () => new Map(Store.state.projects.map((p) => [p.id, p]));
  const currentProject = () => Store.project(ui.view);

  /* ---------- Avisos ---------- */

  let toastTimer;
  function toast(message, undo) {
    clearTimeout(toastTimer);
    const box = $('#toast');
    box.replaceChildren(el('span', {}, message));
    if (undo) {
      box.append(el('button', { type: 'button', onclick: () => { box.replaceChildren(); undo(); } }, 'Deshacer'));
    }
    toastTimer = setTimeout(() => box.replaceChildren(), undo ? 7000 : 4000);
  }

  /* ---------- Muestras de color ---------- */

  let swatchCount = 0;
  // auto: texto de la opción "sin color propio"; si falta, hay que elegir un color.
  function swatches(box, { auto, onchange } = {}) {
    const name = `color-${++swatchCount}`;
    const option = (key, label) =>
      el('label', { class: key ? 'swatch' : 'swatch auto', 'data-color': key || null, title: label },
        el('input', { type: 'radio', name, value: key, 'aria-label': label }), el('span'));
    box.replaceChildren(
      ...(auto ? [option('', auto)] : []),
      ...Core.COLORS.map((c) => option(c.key, c.name))
    );
    const control = {
      get value() { return box.querySelector('input:checked')?.value || null; },
      set value(key) { box.querySelector(`input[value="${key || ''}"]`).checked = true; },
    };
    if (onchange) box.addEventListener('change', () => onchange(control.value));
    return control;
  }

  /* ---------- Entrada rápida ---------- */

  const form = $('#composer');
  const input = $('#new-title');
  const projectSelect = $('#new-project-select');
  const dueInput = $('#new-due');
  const starBtn = $('#new-star');
  const NEW_PROJECT = '__nuevo__';
  let manual = {}; // lo elegido con los controles manda sobre lo escrito en el texto

  const newColor = swatches($('#new-color'), {
    auto: 'Color del proyecto',
    onchange: (value) => { manual.color = value; },
  });

  function resetComposer() {
    manual = {};
    input.value = '';
    newColor.value = null;
  }

  function draft() {
    const parsed = Core.parse(input.value, {
      today,
      projects: Store.state.projects,
      skip: { due: 'due' in manual, project: 'projectId' in manual, star: 'star' in manual },
    });
    const pick = (key, fromText, fallback) =>
      key in manual ? manual[key] : fromText !== undefined ? fromText : fallback;
    return {
      title: parsed.title,
      projectId: pick('projectId', parsed.project && (parsed.project.id || null), currentProject()?.id || null),
      newProject: parsed.project?.name || null,
      due: pick('due', parsed.due, ui.day || (ui.view === 'today' ? today : null)),
      star: pick('star', parsed.star, false),
      color: manual.color || null,
    };
  }

  const drawnOptions = new WeakMap(); // evita rehacer el desplegable en cada tecla
  function projectOptions(select, value, newName) {
    const drawn = drawnOptions.get(select);
    const same = drawn && drawn.projects === Store.state.projects && drawn.newName === newName;
    drawnOptions.set(select, { projects: Store.state.projects, newName });
    if (!same) select.replaceChildren(
      new Option('Sin proyecto', ''),
      ...Store.state.projects.map((p) => new Option(p.name, p.id)),
      ...(newName ? [new Option(`Crear «${newName}»`, NEW_PROJECT)] : [])
    );
    select.value = newName ? NEW_PROJECT : value || '';
  }

  function syncComposer() {
    const d = draft();
    projectOptions(projectSelect, d.projectId, d.newProject);
    if (dueInput.value !== (d.due || '')) dueInput.value = d.due || '';
    starBtn.setAttribute('aria-pressed', String(d.star));
    const hint = $('#composer-hint');
    const raw = input.value.replace(/\s+/g, ' ').trim();
    if (raw && raw !== d.title) hint.replaceChildren('Se guardará como ', el('b', {}, d.title));
    else hint.textContent = 'Puedes escribir todo en una línea: Pagar la luz el viernes #Casa !';
  }

  input.addEventListener('input', syncComposer);
  form.addEventListener('focusin', () => form.classList.add('opened'));
  projectSelect.addEventListener('change', () => {
    if (projectSelect.value === NEW_PROJECT) delete manual.projectId;
    else manual.projectId = projectSelect.value || null;
    syncComposer();
  });
  dueInput.addEventListener('change', () => {
    manual.due = dueInput.value || null;
    syncComposer();
  });
  starBtn.addEventListener('click', () => {
    manual.star = starBtn.getAttribute('aria-pressed') !== 'true';
    syncComposer();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { newProject, ...data } = draft();
    if (!data.title) {
      input.focus();
      return;
    }
    resetComposer();
    if (newProject) data.projectId = Store.addProject({ name: newProject }).id;
    const t = Store.addTask(data);
    input.focus();
    if (!Core.filterTasks([t], ui, projectsById(), today).length) {
      const where = [Store.project(t.projectId)?.name, t.due && Core.dueLabel(t.due, today)].filter(Boolean);
      toast(`Tarea guardada${where.length ? `: ${where.join(', ')}` : ''}`);
    }
  });

  /* ---------- Barra lateral ---------- */

  function renderSide() {
    const open = Store.state.tasks.filter((t) => !t.done);
    const due = open.filter((t) => t.due && t.due <= today);
    const late = due.filter((t) => t.due < today).length;
    const perProject = new Map();
    for (const t of open) perProject.set(t.projectId, (perProject.get(t.projectId) || 0) + 1);

    const item = (view, label, count, { color, alert } = {}) =>
      el('button', {
        type: 'button', class: 'nav-item', 'data-view': view,
        'aria-current': ui.view === view ? 'page' : null,
        title: alert ? plural(late, 'tarea atrasada', 'tareas atrasadas') : null,
      },
        color && dot(color),
        el('span', { class: 'name' }, label),
        count ? el('span', { class: alert ? 'count late' : 'count' }, String(count)) : null);

    // Se redibuja entera: conserva el foco de teclado.
    const focused = document.activeElement?.closest?.('.nav-item')?.dataset.view;
    $('#views').replaceChildren(
      item('today', 'Hoy', due.length, { alert: late > 0 }),
      item('all', 'Todas', open.length),
      item('done', 'Completadas', 0)
    );
    $('#projects').replaceChildren(
      ...Store.state.projects.map((p) => item(p.id, p.name, perProject.get(p.id), { color: p.color }))
    );
    if (!Store.state.projects.length) {
      $('#projects').append(el('p', { class: 'nav-hint' }, 'Aún no hay proyectos'));
    }
    if (focused) document.querySelector(`.nav-item[data-view="${CSS.escape(focused)}"]`)?.focus();
  }

  $('#side').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (btn) goTo(btn.dataset.view);
  });

  function toggleMenu(open) {
    document.body.classList.toggle('nav-open', open);
    $('#menu').setAttribute('aria-expanded', String(open));
    if (open) document.querySelector('.nav-item[aria-current]')?.focus();
  }
  $('#menu').addEventListener('click', () => toggleMenu(true));
  $('#scrim').addEventListener('click', () => toggleMenu(false));

  /* ---------- Horizonte de 14 días ---------- */

  const MAX_BARS = 6;
  function renderHorizon(byId) {
    const box = $('#horizon');
    box.hidden = ui.view === 'done';
    if (box.hidden) return;

    const scope = { ...ui, day: null, view: currentProject() ? ui.view : 'all' };
    const byDay = new Map();
    for (const t of Core.filterTasks(Store.state.tasks, scope, byId, today)) {
      if (!t.due) continue;
      if (!byDay.has(t.due)) byDay.set(t.due, []);
      byDay.get(t.due).push(t);
    }

    const focused = document.activeElement?.closest?.('.day')?.dataset.day;
    const cells = [];
    for (let i = 0; i < 14; i++) {
      const iso = Core.addDays(today, i);
      const tasks = byDay.get(iso) || [];
      const num = Number(iso.slice(8));
      const wd = Core.weekdayShort(iso);
      const label = `${Core.longDate(iso)}: ${plural(tasks.length, 'tarea', 'tareas')}`;
      const colors = tasks.map((t) => Core.colorOf(t, byId)).sort();
      const shown = tasks.length > MAX_BARS ? MAX_BARS - 1 : tasks.length;
      cells.push(
        el('button', {
          type: 'button',
          class: `day${i === 0 ? ' today' : ''}${['sáb', 'dom'].includes(wd) ? ' weekend' : ''}`,
          'data-day': iso,
          'aria-pressed': String(ui.day === iso),
          'aria-label': label,
          title: label,
        },
          el('span', { class: 'wd' }, num === 1 ? Core.monthShort(iso) : wd),
          el('span', { class: 'num' }, String(num)),
          el('span', { class: 'bars' },
            tasks.length > shown && el('span', {}, `+${tasks.length - shown}`),
            ...colors.slice(0, shown).map((c) => el('i', { 'data-color': c }))))
      );
    }
    const left = box.scrollLeft;
    box.replaceChildren(...cells);
    box.scrollLeft = left;
    if (focused) box.querySelector(`[data-day="${focused}"]`)?.focus();
  }

  $('#horizon').addEventListener('click', (e) => {
    const iso = e.target.closest('.day')?.dataset.day;
    if (!iso) return;
    if (ui.day === iso) setUI({ day: null });
    else setUI({ day: iso, view: ui.view === 'today' ? 'all' : ui.view });
  });

  /* ---------- Cabecera, agrupación y filtros ---------- */

  function renderHead() {
    const p = currentProject();
    const title = p ? p.name : { today: 'Hoy', done: 'Completadas' }[ui.view] || 'Todas las tareas';
    $('#title').textContent = title;
    $('#edit-project').hidden = !p;
    $('#composer').hidden = ui.view === 'done';
    document.title = `${title} · Al día`;
    $('#problem').hidden = !Store.problem;
    $('#problem').textContent = Store.problem || '';
  }

  // Dentro de un proyecto no tiene sentido agrupar por proyecto.
  const groupMode = () =>
    ui.view === 'done' ? 'done' : currentProject() && ui.group === 'project' ? 'date' : ui.group;

  function renderTools(byId) {
    const modes = [['date', 'Fecha'], ['project', 'Proyecto'], ['color', 'Color']];
    const group = $('#group');
    const focusedMode = group.contains(document.activeElement) && document.activeElement.dataset.mode;
    group.hidden = ui.view === 'done';
    group.replaceChildren(
      ...modes
        .filter(([m]) => m !== 'project' || !currentProject())
        .map(([m, label]) =>
          el('button', { type: 'button', 'data-mode': m, 'aria-pressed': String(groupMode() === m) }, label))
    );
    if (focusedMode) group.querySelector(`[data-mode="${focusedMode}"]`)?.focus();

    const filter = $('#color-filter');
    const inView = Core.filterTasks(Store.state.tasks, { ...ui, color: null }, byId, today);
    const used = new Set(inView.map((t) => Core.colorOf(t, byId)));
    if (ui.color) used.add(ui.color); // que siempre se pueda quitar el filtro
    const colors = Core.COLORS.filter((c) => used.has(c.key));
    const focusedColor = filter.contains(document.activeElement) && document.activeElement.dataset.key;
    filter.hidden = colors.length < 2 && !ui.color;
    filter.classList.toggle('active', Boolean(ui.color));
    filter.replaceChildren(
      ...colors.map((c) => {
        const label = `Ver solo ${c.name.toLowerCase()}`;
        return el('button', {
          type: 'button', 'data-key': c.key, title: label,
          'aria-label': label, 'aria-pressed': String(ui.color === c.key),
        }, dot(c.key));
      })
    );
    if (focusedColor) filter.querySelector(`[data-key="${focusedColor}"]`)?.focus();

    const chip = $('#day-chip');
    chip.hidden = !ui.day;
    if (ui.day) {
      chip.replaceChildren(Core.longDate(ui.day), icon('x'));
      chip.setAttribute('aria-label', `Quitar filtro: ${Core.longDate(ui.day)}`);
    }
    $('#tools').hidden = !Store.state.tasks.length;
  }

  $('#group').addEventListener('click', (e) => {
    const mode = e.target.closest('button')?.dataset.mode;
    if (mode) setUI({ group: mode });
  });
  $('#color-filter').addEventListener('click', (e) => {
    const key = e.target.closest('button')?.dataset.key;
    if (key) setUI({ color: ui.color === key ? null : key });
  });
  $('#day-chip').addEventListener('click', () => setUI({ day: null }));

  const search = $('#search');
  search.addEventListener('input', () => setUI({ q: search.value }));
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    search.value = '';
    setUI({ q: '' });
    search.blur();
  });

  /* ---------- Lista ---------- */

  // Solo se vuelve a crear la fila de una tarea si algo suyo cambió.
  const rows = new Map(); // id → { node, task, project, ctx }
  const groups = new Map(); // clave → { node, head, list }

  function row(task, project, showProject) {
    const ctx = `${today}|${showProject}`;
    const cached = rows.get(task.id);
    if (cached && cached.task === task && cached.project === project && cached.ctx === ctx) return cached.node;

    let due = null;
    if (task.due) {
      const late = !task.done && task.due < today;
      const cls = late ? ' is-late' : !task.done && task.due === today ? ' is-today' : '';
      due = el('span', { class: `due${cls}`, title: Core.longDate(task.due) }, Core.dueLabel(task.due, today));
    }
    let star = null;
    if (task.star) {
      star = icon('star', 'i star');
      star.removeAttribute('aria-hidden');
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', 'Importante');
    }
    const node = el('li', {
      class: task.done ? 'row done' : 'row', 'data-id': task.id, draggable: 'true',
      'data-color': task.color || project?.color,
    },
      el('button', {
        type: 'button', class: 'check', role: 'checkbox', 'aria-checked': String(Boolean(task.done)),
        'aria-label': `Completar: ${task.title}`,
      }, el('span', {}, icon('check'))),
      el('button', { type: 'button', class: 'open' },
        el('span', { class: 'text' },
          el('span', { class: 't' }, task.title),
          task.notes && el('span', { class: 'n' }, task.notes.split('\n')[0])),
        star,
        showProject && project &&
          el('span', { class: 'tag', title: project.name }, dot(project.color), el('span', {}, project.name)),
        due));
    rows.set(task.id, { node, task, project, ctx });
    return node;
  }

  function renderList(byId) {
    const mode = groupMode();
    const visible = Core.filterTasks(Store.state.tasks, ui, byId, today);
    const showProject = !currentProject() && mode !== 'project';
    const sections = [];
    let room = limit;
    for (const g of Core.groupTasks(visible, mode, Store.state.projects, today)) {
      if (!room) break;
      const shown = g.tasks.slice(0, room);
      room -= shown.length;
      const cacheKey = `${mode}:${g.key}`;
      let s = groups.get(cacheKey);
      if (!s) {
        const head = el('h3', { class: 'group-head' });
        const ul = el('ul');
        s = { head, ul, node: el('section', { class: 'group', 'data-key': g.key }, head, ul) };
        groups.set(cacheKey, s);
      }
      s.head.replaceChildren(
        ...(g.color ? [dot(g.color)] : []),
        g.label,
        el('span', { class: 'count' }, String(g.tasks.length))
      );
      reconcile(s.ul, shown.map((t) => row(t, byId.get(t.projectId), showProject)));
      sections.push(s.node);
    }
    reconcile(list, sections);
    const more = $('#more');
    more.hidden = visible.length <= limit;
    more.textContent = `Mostrar más (quedan ${visible.length - limit})`;
    renderEmpty(visible.length);

    if (rows.size > Store.state.tasks.length) {
      const alive = new Set(Store.state.tasks.map((t) => t.id));
      for (const id of rows.keys()) if (!alive.has(id)) rows.delete(id);
    }
  }

  const EXAMPLES = ['Pagar la luz el viernes #Casa', 'Llamar al dentista mañana !', 'Entregar informe en 2 semanas #Trabajo'];

  function renderEmpty(count) {
    const box = $('#empty');
    box.hidden = count > 0;
    if (count) return;
    const say = (title, text, ...more) => box.replaceChildren(el('strong', {}, title), text, ...more);

    if (ui.q) say('Sin resultados', `Ninguna tarea de esta vista contiene «${ui.q}».`);
    else if (ui.color) say('Nada de este color', 'Pulsa otra vez el color para ver todas las tareas.');
    else if (ui.view === 'done') say('Nada completado todavía', 'Aquí quedarán las tareas que marques como hechas.');
    else if (!Store.state.tasks.length) {
      say('Empieza con tu primera tarea', 'Escríbela arriba o prueba con un ejemplo:',
        el('div', { class: 'examples' }, ...EXAMPLES.map((text) =>
          el('button', {
            type: 'button',
            onclick: () => { input.value = text; syncComposer(); input.focus(); },
          }, text))));
    } else if (ui.day) say('Día libre', `No hay tareas para el ${Core.longDate(ui.day).toLowerCase()}.`);
    else if (ui.view === 'today') say('Estás al día', 'No hay nada para hoy ni atrasado.');
    else if (currentProject()) say('Proyecto sin tareas pendientes', 'Lo que escribas arriba se guardará en este proyecto.');
    else say('Todo hecho', 'No queda ninguna tarea pendiente.');
  }

  function toggleDone(id, viaKeyboard) {
    const t = Store.task(id);
    if (!t) return;
    // Con teclado, el foco pasa a la tarea siguiente en vez de perderse.
    let nextId;
    if (viaKeyboard) {
      const all = [...list.querySelectorAll('.row')];
      const i = all.findIndex((r) => r.dataset.id === id);
      nextId = (all[i + 1] || all[i - 1])?.dataset.id;
    }
    Store.updateTask(id, { done: t.done ? null : Date.now() });
    if (viaKeyboard) (rows.get(nextId)?.node.querySelector('.check') || input).focus();
    toast(t.done ? 'De vuelta a pendientes' : 'Completada', () => Store.updateTask(id, { done: t.done }));
  }

  $('#more').addEventListener('click', () => {
    limit += PAGE;
    render();
  });

  const list = $('#list');
  list.addEventListener('click', (e) => {
    const id = e.target.closest('.row')?.dataset.id;
    if (!id) return;
    if (e.target.closest('.check')) toggleDone(id, e.detail === 0);
    else if (e.target.closest('.open')) openTask(id);
  });

  /* ---------- Arrastrar: a un día (cambia la fecha) o a un proyecto ---------- */

  let dragged = null;
  list.addEventListener('dragstart', (e) => {
    const r = e.target.closest('.row');
    if (!r) return;
    dragged = r.dataset.id;
    e.dataTransfer.setData('text/plain', Store.task(dragged)?.title || '');
    e.dataTransfer.effectAllowed = 'move';
    r.classList.add('dragging');
  });
  document.addEventListener('dragend', () => {
    dragged = null;
    document.querySelectorAll('.dragging, .drop').forEach((n) => n.classList.remove('dragging', 'drop'));
  });
  const dropTarget = (e) => dragged && e.target.closest('.day, #projects .nav-item');
  document.addEventListener('dragover', (e) => {
    const target = dropTarget(e);
    document.querySelectorAll('.drop').forEach((n) => n !== target && n.classList.remove('drop'));
    if (!target) return;
    e.preventDefault();
    target.classList.add('drop');
  });
  document.addEventListener('drop', (e) => {
    const target = dropTarget(e);
    const t = dragged && Store.task(dragged);
    if (!target || !t) return;
    e.preventDefault();
    const { day, view } = target.dataset;
    const label = day ? Core.longDate(day) : Store.project(view).name;
    const undo = day ? { due: t.due } : { projectId: t.projectId };
    dragged = null;
    Store.updateTask(t.id, day ? { due: day } : { projectId: view });
    toast(`Movida a ${label}`, () => Store.updateTask(t.id, undo));
  });

  /* ---------- Diálogos ---------- */

  document.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog').close('')));

  const taskDialog = $('#task-dialog');
  const taskColor = swatches($('#t-color'), { auto: 'Color del proyecto' });
  let editing = null;

  function openTask(id) {
    const t = Store.task(id);
    if (!t) return;
    editing = id;
    $('#t-title').value = t.title;
    $('#t-notes').value = t.notes;
    $('#t-due').value = t.due || '';
    $('#t-star').checked = t.star;
    taskColor.value = t.color;
    projectOptions($('#t-project'), t.projectId);
    const dates = [
      ['Hoy', today], ['Mañana', Core.addDays(today, 1)],
      ['El lunes', Core.nextWeekday(today, 1)], ['En una semana', Core.addDays(today, 7)], ['Sin fecha', ''],
    ];
    $('#t-quick').replaceChildren(...dates.map(([label, iso]) =>
      el('button', { type: 'button', onclick: () => { $('#t-due').value = iso; } }, label)));
    taskDialog.returnValue = '';
    taskDialog.showModal();
  }

  taskDialog.addEventListener('close', () => {
    const id = editing;
    editing = null;
    if (taskDialog.returnValue !== 'save' || !Store.task(id)) return;
    Store.updateTask(id, {
      title: $('#t-title').value.trim() || Store.task(id).title,
      notes: $('#t-notes').value.trim(),
      projectId: $('#t-project').value || null,
      due: $('#t-due').value || null,
      color: taskColor.value,
      star: $('#t-star').checked,
    });
  });

  $('#t-delete').addEventListener('click', () => {
    const id = editing;
    taskDialog.close('');
    if (Store.task(id)) toast('Tarea eliminada', Store.removeTask(id));
  });

  const projectDialog = $('#project-dialog');
  const projectColor = swatches($('#p-color'));
  let editingProject = null; // null = nuevo

  function openProject(id) {
    const p = id && Store.project(id);
    editingProject = p ? id : null;
    $('#project-dialog-title').textContent = p ? 'Editar proyecto' : 'Nuevo proyecto';
    $('#p-save').textContent = p ? 'Guardar' : 'Crear proyecto';
    $('#p-delete').hidden = !p;
    $('#p-name').value = p ? p.name : '';
    projectColor.value = p ? p.color : Store.freeColor();
    projectDialog.returnValue = '';
    projectDialog.showModal();
  }

  projectDialog.addEventListener('close', () => {
    if (projectDialog.returnValue !== 'save') return;
    const name = $('#p-name').value.trim();
    if (!name) return;
    const data = { name, color: projectColor.value };
    if (editingProject) Store.updateProject(editingProject, data);
    else goTo(Store.addProject(data).id);
  });

  $('#p-delete').addEventListener('click', () => {
    const p = Store.project(editingProject);
    projectDialog.close('');
    if (!p) return;
    const undo = Store.removeProject(p.id);
    goTo('all');
    toast(`«${p.name}» eliminado; sus tareas siguen en Todas`, () => { undo(); goTo(p.id); });
  });

  $('#new-project').addEventListener('click', () => openProject(null));
  $('#edit-project').addEventListener('click', () => openProject(ui.view));

  /* ---------- Copia de seguridad ---------- */

  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(Store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `al-dia-${today}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  const fileInput = $('#import-file');
  $('#import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      const { count, undo } = Store.importData(JSON.parse(await file.text()));
      toast(plural(count, 'tarea importada', 'tareas importadas'), undo);
    } catch (err) {
      console.error(err);
      toast('Ese archivo no es una copia de Al día');
    } finally {
      fileInput.value = '';
    }
  });

  /* ---------- Teclado y cambio de día ---------- */

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) {
      toggleMenu(false);
      $('#menu').focus();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]') || e.target.closest('input, textarea, select')) return;
    const target = { n: input, '/': search }[e.key.toLowerCase()];
    if (!target || target.closest('[hidden]')) return;
    e.preventDefault();
    target.focus();
  });

  function checkDay() {
    if (Core.todayISO() === today) return;
    today = Core.todayISO();
    if (ui.day && ui.day < today) ui.day = null;
    render();
  }
  setInterval(checkDay, 60000);
  document.addEventListener('visibilitychange', () => document.hidden || checkDay());

  /* ---------- Arranque ---------- */

  function render() {
    if (!['today', 'all', 'done'].includes(ui.view) && !currentProject()) ui.view = 'all';
    const byId = projectsById();
    renderSide();
    renderHead();
    renderHorizon(byId);
    renderTools(byId);
    renderList(byId);
    syncComposer();
  }

  // Dibujar antes de tener los datos haría olvidar la vista guardada.
  Store.ready.then(() => {
    resetComposer();
    Store.subscribe(render);
    render();
    if (matchMedia('(min-width: 761px)').matches && !input.closest('[hidden]')) input.focus();
  });
})();
