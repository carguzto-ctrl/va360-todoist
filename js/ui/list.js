'use strict';
// La lista de tareas por grupos: filas, insignias y arrastrar a un día o a un proyecto.
const List = (() => {
  const { $, el, icon, dot, reconcile } = Dom;
  const { ui } = App;
  const list = $('#list');

  /* ---------- Insignias de la fila ---------- */

  // { order?, key(task) → texto, render(task) → nodo o null }. La fila se rehace si cambia la clave.
  const badges = [];
  function addBadge(badge) {
    badges.push({ order: 0, ...badge });
    badges.sort((a, b) => a.order - b.order);
  }

  /* ---------- Filas ---------- */

  // Solo se vuelve a crear la fila de una tarea si algo suyo cambió.
  const rows = new Map(); // id → { node, task, project, ctx }
  const groups = new Map(); // clave → { node, head, list }

  function row(task, project, showProject) {
    const { today } = App;
    const editable = App.can('task.edit', task);
    const ctx = [today, showProject, editable, ...badges.map((b) => b.key(task))].join('|');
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
      class: task.done ? 'row done' : 'row', 'data-id': task.id, draggable: editable && 'true',
      'data-color': task.color || project?.color,
    },
      el('button', {
        type: 'button', class: 'check', role: 'checkbox', 'aria-checked': String(Boolean(task.done)),
        'aria-label': `Completar: ${task.title}`, disabled: !editable,
      }, el('span', {}, icon('check'))),
      el('button', { type: 'button', class: 'open' },
        el('span', { class: 'text' },
          el('span', { class: 't' }, task.title),
          task.notes && el('span', { class: 'n' }, task.notes.split('\n')[0])),
        star,
        ...badges.map((b) => b.render(task)),
        showProject && project &&
          el('span', { class: 'tag', title: project.name }, ProjectMark.mark(project), el('span', {}, project.name)),
        due));
    rows.set(task.id, { node, task, project, ctx });
    return node;
  }

  function render() {
    const { tasks, projects } = App.data();
    const byId = App.projectsById();
    const mode = Toolbar.groupMode();
    const visible = Core.filterTasks(tasks, ui, byId, App.today);
    const showProject = !App.currentProject() && mode !== 'project';
    const sections = [];
    let room = ui.limit;
    for (const g of Core.groupTasks(visible, mode, projects, App.today)) {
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
      const project = mode === 'project' && byId.get(g.key);
      s.head.replaceChildren(
        ...(project ? [ProjectMark.mark(project)] : g.color ? [dot(g.color)] : []),
        g.label,
        el('span', { class: 'count' }, String(g.tasks.length))
      );
      reconcile(s.ul, shown.map((t) => row(t, byId.get(t.projectId), showProject)));
      sections.push(s.node);
    }
    reconcile(list, sections);
    const more = $('#more');
    more.hidden = visible.length <= ui.limit;
    more.textContent = `Mostrar más (quedan ${visible.length - ui.limit})`;
    renderEmpty(visible.length);

    if (rows.size > tasks.length) {
      const alive = new Set(tasks.map((t) => t.id));
      for (const id of rows.keys()) if (!alive.has(id)) rows.delete(id);
    }
  }

  /* ---------- Lista vacía ---------- */

  const EXAMPLES = ['Pagar la luz el viernes #Casa', 'Llamar al dentista mañana !', 'Entregar informe en 2 semanas #Trabajo'];

  function renderEmpty(count) {
    const box = $('#empty');
    box.hidden = count > 0;
    if (count) return;
    const say = (title, text, ...more) => box.replaceChildren(el('strong', {}, title), text, ...more);
    const view = App.currentView();

    if (ui.q) say('Sin resultados', `Ninguna tarea de esta vista contiene «${ui.q}».`);
    else if (ui.color) say('Nada de este color', 'Pulsa otra vez el color para ver todas las tareas.');
    else if (ui.view === 'done') say(...view.empty);
    else if (!App.data().tasks.length && !$('#composer').hidden) {
      say('Empieza con tu primera tarea', 'Escríbela arriba o prueba con un ejemplo:',
        el('div', { class: 'examples' }, ...EXAMPLES.map((text) =>
          el('button', { type: 'button', onclick: () => Composer.write(text) }, text))));
    } else if (ui.day) say('Día libre', `No hay tareas para el ${Core.longDate(ui.day).toLowerCase()}.`);
    else if (view?.empty) say(...view.empty);
    else if (App.currentProject()) say('Proyecto sin tareas pendientes', 'Lo que escribas arriba se guardará en este proyecto.');
    else say('Todo hecho', 'No queda ninguna tarea pendiente.');
  }

  /* ---------- Acciones ---------- */

  function toggleDone(id, viaKeyboard) {
    // Con teclado, el foco pasa a la tarea siguiente en vez de perderse.
    let nextId;
    if (viaKeyboard) {
      const all = [...list.querySelectorAll('.row')];
      const i = all.findIndex((r) => r.dataset.id === id);
      nextId = (all[i + 1] || all[i - 1])?.dataset.id;
    }
    App.toggleDone(id);
    if (viaKeyboard) {
      const fallback = $('#composer').hidden ? $('#list-screen') : Composer.input;
      (rows.get(nextId)?.node.querySelector('.check') || fallback).focus();
    }
  }

  // Lleva el foco a la fila de una tarea. Devuelve false si no está en la lista.
  function focusTask(id) {
    const node = rows.get(id)?.node;
    if (!node?.isConnected) return false;
    node.querySelector('.open').focus({ preventScroll: true });
    return true;
  }

  $('#more').addEventListener('click', () => App.setUI({ limit: ui.limit + App.PAGE }));

  list.addEventListener('click', (e) => {
    const id = e.target.closest('.row')?.dataset.id;
    if (!id) return;
    if (e.target.closest('.check')) toggleDone(id, e.detail === 0);
    else if (e.target.closest('.open')) TaskScreen.open(id);
  });

  /* ---------- Arrastrar: a un día (cambia la fecha) o a un proyecto ---------- */

  let dragged = null;
  list.addEventListener('dragstart', (e) => {
    const r = e.target.closest('.row');
    if (!r) return;
    dragged = r.dataset.id;
    e.dataTransfer.setData('text/plain', App.task(dragged)?.title || '');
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
    const t = dragged && App.task(dragged);
    if (!target || !t) return;
    e.preventDefault();
    const { day, view } = target.dataset;
    const label = day ? Core.longDate(day) : App.project(view).name;
    const undo = day ? { due: t.due } : { projectId: t.projectId };
    dragged = null;
    Store.updateTask(t.id, day ? { due: day } : { projectId: view });
    App.toast(`Movida a ${label}`, () => Store.updateTask(t.id, undo));
  });

  return { addBadge, render, focusTask };
})();
