'use strict';
// Pantallas según la dirección: '' (la lista), #/tarea/<id>, #/equipo… Así funcionan Atrás, Adelante y recargar.
// Una ruta es { name, param }. Cada pantalla es la <section data-screen="name"> de index.html.
const Router = (() => {
  const HOME = { name: '', param: null };
  const screens = new Map();
  const guards = [];
  const listeners = new Set();
  let current = null; // ninguna hasta el primer update()

  const same = (a, b) => Boolean(a && b) && a.name === b.name && a.param === b.param;
  const href = ({ name, param }) =>
    `#/${[name, param].filter(Boolean).map(encodeURIComponent).join('/')}`;

  function parse(hash) {
    try {
      const [name, param] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
      return { name, param: param || null };
    } catch { // % mal escrito en la dirección
      return { name: null, param: null }; // ninguna pantalla se llama así: irá a la lista
    }
  }

  /* ---------- Registro ---------- */

  // screen: { show(param, from), hide(), update() }. from es la ruta de la que se viene.
  // show y update devuelven false si ya no hay nada que enseñar: se vuelve a la lista.
  const add = (name, screen) => screens.set(name, screen);

  // fn(route) devuelve otra ruta para desviar, o null. Se consulta en cada update().
  const guard = (fn) => guards.push(fn);

  /* ---------- Cambio de pantalla ---------- */

  // Cambia la dirección sin crear una entrada en el historial.
  const correct = (route) => history.replaceState(history.state, '', href(route));

  function wanted() {
    const asked = parse(location.hash);
    let route = screens.has(asked.name) ? asked : HOME;
    for (const fn of guards) {
      const other = fn(route);
      if (other) {
        route = { ...HOME, ...other };
        break;
      }
    }
    if (!same(route, asked)) correct(route);
    return route;
  }

  function step() {
    const from = current;
    const route = wanted();
    let alive;
    if (same(route, from)) {
      alive = screens.get(route.name).update?.();
    } else {
      current = route;
      if (from) screens.get(from.name).hide?.();
      document.querySelectorAll('[data-screen]').forEach((s) => { s.hidden = s.dataset.screen !== route.name; });
      Dom.$('.main').scrollTop = 0;
      alive = screens.get(route.name).show(route.param, from);
    }
    if (alive === false && route.name) {
      correct(HOME);
      again = true;
    }
  }

  let running = false;
  let again = false;
  // Pone la pantalla al día con la dirección y los datos. Una pantalla puede pedir otro
  // update() mientras cambia (p. ej. al guardar antes de irse): se atiende al acabar.
  function update() {
    again = true;
    if (running) return;
    running = true;
    try {
      while (again) {
        again = false;
        step();
      }
    } finally {
      running = false;
    }
  }

  /* ---------- Navegación ---------- */

  const changed = () => listeners.forEach((fn) => fn());

  function go(name, param = null, { replace = false } = {}) {
    const route = { name, param };
    if (same(route, parse(location.hash))) return;
    if (replace) correct(route);
    else history.pushState({ from: href(current || HOME) }, '', href(route));
    changed();
  }

  // Vuelve a la lista. Si se vino de ella usa el Atrás del navegador, para no alargar el historial.
  function back() {
    if (history.state?.from === href(HOME)) history.back();
    else go('');
  }

  // Salta con Atrás, Adelante, un enlace o al escribir la dirección; pushState no lo dispara.
  window.addEventListener('hashchange', changed);

  return {
    add, guard, update, go, back, href,
    subscribe: (fn) => listeners.add(fn),
    get current() { return current || HOME; },
  };
})();
