'use strict';
// Quién está usando la aplicación. Solo recuerda un id: el usuario se busca en los datos en cada
// lectura, así que nunca está desfasado. Store, que tiene los datos, le dice cómo buscarlo (`lookup`).
const createSession = (prefix) => {
  const KEY = `${prefix}:sesion`;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  let find = () => null;
  let id = read();

  function read() {
    try {
      return localStorage.getItem(KEY) || null;
    } catch (err) {
      console.warn('No se pudo recuperar la sesión', err);
      return null;
    }
  }

  function remember(next) {
    if (id === next) return;
    const previous = id;
    id = next;
    try {
      if (id) localStorage.setItem(KEY, id);
      // Si otra pestaña ya entró con otro usuario, esa sesión no es la que se cierra.
      else if (localStorage.getItem(KEY) === previous) localStorage.removeItem(KEY);
    } catch (err) {
      console.warn('No se pudo recordar la sesión', err);
    }
    emit();
  }

  // Otra pestaña entró o salió.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    const stored = read();
    if (stored === id) return;
    id = stored;
    emit();
  });

  const active = (userId) => {
    const user = userId && find(userId);
    return user?.active ? user : null;
  };

  return {
    get user() { return active(id); },
    signIn(userId) {
      if (!active(userId)) throw new Error('Ese usuario no puede entrar.');
      remember(userId);
    },
    signOut: () => remember(null),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    lookup(fn) { find = fn; },
  };
};

const Session = createSession(Model.PREFIX);
