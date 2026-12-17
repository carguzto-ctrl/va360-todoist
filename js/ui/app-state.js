'use strict';
// Estado de la interfaz (vista, filtros…) y redibujado. Las partes de la página se registran aquí y App
// las llama: las conoce por lo que registran, nunca por su nombre.
const App = (() => {
  const { $, el, plural } = Dom;

  /* ---------- Datos a la vista ---------- */

  // Lo que el usuario actual puede ver. Toda la interfaz lee de aquí.
  const data = () => Store.visible;
  const task = (id) => Store.task(id);
  const project = (id) => Store.project(id);
  const projectsById = () => new Map(data().projects.map((p) => [p.id, p]));
  const can = (action, subject) => Store.can(action, subject);

  /* ---------- Vistas de la lista ---------- */

  // { id, label, title?, order?, count(open), alert?(open), empty? }. Además de estas, cada proyecto es una vista.
  // open: las tareas pendientes. alert: aviso que resalta la cuenta. empty: [título, texto] si no hay nada.
  // shown?(): si se ofrece ahora; sin ella, siempre. Si deja de ofrecerse estando abierta, se vuelve a Todas.
  const views = [];
  function addView(view) {
    views.push({ order: 50, ...view });
    views.sort((a, b) => a.order - b.order);
  }

  /* ---------- Estado de la interfaz ---------- */

  const UI_KEY = `${Model.PREFIX}:ui`;
  const PAGE = 150; // filas que se dibujan de una vez: la velocidad no depende del total de tareas
  const ui = { view: 'all', group: 'date', day: null, color: null, q: '', limit: PAGE };
  // Quién mira (id o null): Core.filterTasks lo necesita para la vista «Asignadas a mí».
  Object.defineProperty(ui, 'me', { enumerable: true, get: () => Session.user?.id ?? null });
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

  const currentView = () => views.find((v) => v.id === ui.view && (!v.shown || v.shown()));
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
      box.append(el('button', {
        type: 'button',
        onclick: () => { box.replaceChildren(); attempt(undo); },
      }, 'Deshacer'));
    }
    toastTimer = setTimeout(() => box.replaceChildren(), undo ? 7000 : 4000);
  }

  addPart({
    render() {
      $('#problem').hidden = !Store.problem;
      $('#problem').textContent = Store.problem || '';
    },
  });

  /* ---------- Cambios en los datos ---------- */

  // Store lanza un Error con un mensaje para el usuario cuando algo no se puede hacer: toda llamada pasa
  // por aquí. Devuelve lo que devuelva fn (también si es una promesa), o undefined si no se pudo.
  function attempt(fn) {
    const fail = (err) => {
      console.error(err);
      toast(err.message);
    };
    try {
      const result = fn();
      return result instanceof Promise ? result.catch(fail) : result;
    } catch (err) {
      fail(err);
    }
  }

  // Para las operaciones de Store que devuelven { undo, unassigned }: ofrece Deshacer si se da un mensaje
  // o si, de rebote, alguna tarea se quedó sin asignar.
  function change(fn, message) {
    const result = attempt(fn);
    if (!result) return;
    const count = result.unassigned.length;
    const lost = count > 0 && plural(count, 'tarea se quedó sin asignar', 'tareas se quedaron sin asignar');
    const text = [message, lost].filter(Boolean).join('. ');
    if (text) toast(text, result.undo);
    return result;
  }

  function toggleDone(id) {
    const t = task(id);
    if (!t || !can('task.edit', t)) return;
    change(
      () => Store.updateTask(id, { done: t.done ? null : Date.now() }),
      t.done ? 'De vuelta a pendientes' : 'Completada'
    );
  }

  return {
    ui, setUI, goTo, render, toast, attempt, change, data, can, start, checkDay,
    task, project, projectsById, currentProject, currentView,
    views, addView, addPart, toggleDone, PAGE,
    get today() { return today; },
  };
})();
