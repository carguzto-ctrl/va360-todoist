'use strict';
// Estado de la interfaz (vista, filtros…) y redibujado. Las partes de la página se registran aquí y App
// las llama: las conoce por lo que registran, nunca por su nombre.
const App = (() => {
  const { $, el } = Dom;

  /* ---------- Datos a la vista ---------- */

  // Lo que el usuario actual puede ver. Toda la interfaz lee de aquí.
  const data = () => Store.visible || Store.state;
  const task = (id) => data().tasks.find((t) => t.id === id);
  const project = (id) => data().projects.find((p) => p.id === id);
  const projectsById = () => new Map(data().projects.map((p) => [p.id, p]));
  const can = (action, subject) => (Store.can ? Store.can(action, subject) : true);

  /* ---------- Vistas de la lista ---------- */

  // { id, label, title?, order?, count(open), alert?(open), empty? }. Además de estas, cada proyecto es una vista.
  // open: las tareas pendientes. alert: aviso que resalta la cuenta. empty: [título, texto] si no hay nada.
  const views = [];
  function addView(view) {
    views.push({ order: 50, ...view });
    views.sort((a, b) => a.order - b.order);
  }

  /* ---------- Estado de la interfaz ---------- */

  const UI_KEY = 'aldia:ui';
  const PAGE = 150; // filas que se dibujan de una vez: la velocidad no depende del total de tareas
  const ui = { view: 'all', group: 'date', day: null, color: null, q: '', limit: PAGE };
  let today = Core.todayISO();

  try {
    const saved = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
    if (typeof saved.view === 'string') ui.view = saved.view;
    if (['date', 'project', 'color'].includes(saved.group)) ui.group = saved.group;
  } catch (err) {
    console.warn('No se pudo recuperar la última vista', err);
  }

  function setUI(patch) {
    Object.assign(ui, { limit: PAGE }, patch);
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ view: ui.view, group: ui.group }));
    } catch (err) {
      console.warn('No se pudo recordar la vista', err);
    }
    render();
  }

  const currentView = () => views.find((v) => v.id === ui.view);
  const currentProject = () => project(ui.view);

  // Abre una vista de la lista, desde cualquier pantalla.
  function goTo(view) {
    for (const part of parts) part.reset?.();
    setUI({ view, day: null, color: null, q: '' });
    Router.go('');
    $('.main').scrollTop = 0;
  }

  function checkDay() {
    if (Core.todayISO() === today) return;
    today = Core.todayISO();
    if (ui.day && ui.day < today) ui.day = null;
    render();
  }

  /* ---------- Redibujado ---------- */

  // { render?, reset? }: lo que está a la vista en cualquier pantalla (lo demás lo dibuja su pantalla).
  // render(): en cada cambio. reset(): al elegir otra vista.
  const parts = [];
  const addPart = (part) => parts.push(part);

  let started = false; // sin los datos cargados, dibujar cambiaría la vista guardada
  function render() {
    if (!started) return;
    if (!currentView() && !currentProject()) ui.view = 'all';
    Router.update();
    for (const part of parts) part.render?.();
  }

  function start() {
    started = true;
    Store.subscribe(render);
    Router.subscribe(render);
    render();
  }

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

  addPart({
    render() {
      $('#problem').hidden = !Store.problem;
      $('#problem').textContent = Store.problem || '';
    },
  });

  /* ---------- Acciones comunes ---------- */

  function toggleDone(id) {
    const t = task(id);
    if (!t || !can('task.edit', t)) return;
    Store.updateTask(id, { done: t.done ? null : Date.now() });
    toast(t.done ? 'De vuelta a pendientes' : 'Completada', () => Store.updateTask(id, { done: t.done }));
  }

  return {
    ui, setUI, goTo, render, toast, data, can, start, checkDay,
    task, project, projectsById, currentProject, currentView,
    views, addView, addPart, toggleDone, PAGE,
    get today() { return today; },
  };
})();
