'use strict';
// Dónde se guardan los datos. Hoy, en este navegador (localStorage); el día que haya base de datos
// se escribe otro repositorio con estas mismas tres operaciones y el resto no cambia:
//   load()               promesa con el estado guardado; si falla, su error lleva el mensaje para el usuario
//   save(changes, state) promesa; recibe los cambios y el estado resultante, y usa lo que le convenga
//   subscribe(fn)        avisa cuando los datos cambian desde fuera (aquí, otra pestaña)
// Además, `damaged` dice si hay una copia de datos ilegibles pendiente de recuperar.
const createRepository = (prefix) => {
  const KEY = `${prefix}:v2`;
  const OLD_KEY = `${prefix}:v1`; // primera versión: se lee una vez para migrar y no se toca nunca
  const listeners = new Set();

  const backupsOf = (key) => Object.keys(localStorage).filter((k) => k.startsWith(`${key}:danado-`));

  // Guarda aparte unos datos ilegibles y devuelve el mensaje que los explica.
  function rescue(key, raw) {
    try {
      // Al recargar sin haber cambiado nada, la copia ya está hecha.
      let backup = backupsOf(key).find((k) => localStorage.getItem(k) === raw);
      if (!backup) {
        backup = `${key}:danado-${Date.now()}`;
        localStorage.setItem(backup, raw);
      }
      return `No se pudieron leer tus tareas guardadas. Los datos originales siguen en este navegador como «${backup}».`;
    } catch (err) {
      console.error(err);
      return 'No se pudieron leer tus tareas guardadas. No añadas nada todavía: se sobrescribirían.';
    }
  }

  async function load() {
    let key = KEY;
    let raw;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) { // solo si aún no hay datos nuevos: migrar dos veces los sobrescribiría
        key = OLD_KEY;
        raw = localStorage.getItem(OLD_KEY);
      }
    } catch (err) {
      console.error(err);
      throw new Error('Este navegador no permite guardar datos: los cambios se perderán al cerrar la página.');
    }
    if (!raw) return Model.empty();

    let state;
    try {
      state = Model.clean(JSON.parse(raw));
    } catch (err) {
      console.error(err);
      throw new Error(rescue(key, raw));
    }
    if (key === OLD_KEY) {
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch (err) {
        // No se pierde nada: en el próximo arranque se vuelve a migrar.
        console.error(err);
      }
    }
    return state;
  }

  // Escribe antes de devolver la promesa, para no perder el último cambio al cerrar la página.
  async function save(changes, state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.error(err);
      throw new Error('No se pudo guardar el último cambio. Exporta una copia antes de cerrar la página.');
    }
  }

  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) listeners.forEach((fn) => fn());
  });

  return {
    load, save,
    get damaged() { return backupsOf(KEY).length > 0; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
};

const Repository = createRepository(Model.PREFIX);
