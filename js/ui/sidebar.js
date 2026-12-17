'use strict';
// Barra lateral: vistas y proyectos con sus cuentas, y el menú del móvil.
const Sidebar = (() => {
  const { $, el, plural } = Dom;

  /* ---------- Vistas ---------- */

  const late = (open) => open.filter((t) => t.due && t.due < App.today).length;

  const addView = App.addView;
  addView({
    id: 'today', label: 'Hoy', order: 10,
    count: (open) => open.filter((t) => t.due && t.due <= App.today).length,
    alert: (open) => late(open) > 0 && plural(late(open), 'tarea atrasada', 'tareas atrasadas'),
    empty: ['Estás al día', 'No hay nada para hoy ni atrasado.'],
  });
  addView({
    id: 'all', label: 'Todas', title: 'Todas las tareas', order: 20,
    count: (open) => open.length,
  });
  // Solo con sesión: sin usuarios no hay a quién asignar.
  addView({
    id: 'mine', label: 'Asignadas a mí', order: 30,
    shown: () => Boolean(App.ui.me),
    count: (open) => open.filter((t) => t.assigneeId === App.ui.me).length,
    empty: ['Nada pendiente para ti', 'Aquí verás las tareas que te asignen.'],
  });
  addView({
    id: 'done', label: 'Completadas', order: 90,
    count: () => 0,
    empty: ['Nada completado todavía', 'Aquí quedarán las tareas que marques como hechas.'],
  });

  /* ---------- Dibujo ---------- */

  function item(view, label, count, { mark, alert } = {}) {
    const current = Router.current.name === '' && App.ui.view === view;
    return el('button', {
      type: 'button', class: 'nav-item', 'data-view': view,
      'aria-current': current ? 'page' : null,
      title: alert,
    },
      mark,
      el('span', { class: 'name' }, label),
      count ? el('span', { class: alert ? 'count late' : 'count' }, String(count)) : null);
  }

  function render() {
    const { tasks, projects } = App.data();
    const open = tasks.filter((t) => !t.done);
    const perProject = new Map();
    for (const t of open) perProject.set(t.projectId, (perProject.get(t.projectId) || 0) + 1);

    $('#new-project').hidden = !App.can('project.create');

    // Se redibuja entera: conserva el foco de teclado.
    const focused = document.activeElement?.closest?.('.nav-item')?.dataset.view;
    $('#views').replaceChildren(
      ...App.views
        .filter((v) => !v.shown || v.shown())
        .map((v) => item(v.id, v.label, v.count(open), { alert: v.alert?.(open) }))
    );
    $('#projects').replaceChildren(
      ...projects.map((p) => item(p.id, p.name, perProject.get(p.id), { mark: ProjectMark.mark(p) }))
    );
    if (!projects.length) $('#projects').append(el('p', { class: 'nav-hint' }, 'Aún no hay proyectos'));
    if (focused) document.querySelector(`.nav-item[data-view="${CSS.escape(focused)}"]`)?.focus();
  }

  /* ---------- Menú del móvil ---------- */

  // Cualquier botón .menu abre el menú, para que cada pantalla pueda tener el suyo.
  const menuButtons = () => [...document.querySelectorAll('.menu')];
  const isOpen = () => document.body.classList.contains('nav-open');

  function toggle(open) {
    document.body.classList.toggle('nav-open', open);
    for (const btn of menuButtons()) btn.setAttribute('aria-expanded', String(open));
    if (open) (document.querySelector('.nav-item[aria-current]') || document.querySelector('.nav-item'))?.focus();
  }

  document.addEventListener('click', (e) => e.target.closest('.menu') && toggle(true));
  $('#scrim').addEventListener('click', () => toggle(false));
  $('#side').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item[data-view]');
    if (btn) App.goTo(btn.dataset.view);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    e.preventDefault(); // que Escape no haga nada más
    toggle(false);
    menuButtons().find((btn) => btn.offsetParent)?.focus(); // el de la pantalla a la vista
  });

  App.addPart({ render, reset: () => toggle(false) });

  return { addView, toggle };
})();
