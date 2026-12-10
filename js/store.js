'use strict';
// Estado de la aplicación y guardado en este navegador (localStorage).
// El estado es inmutable: cada cambio crea objetos nuevos, y así la vista sabe qué fila cambió.
const Store = (() => {
  const KEY = 'aldia:v1';
  let state = { projects: [], tasks: [] };
  let problem = null; // mensaje para el usuario si no se puede leer o guardar
  const listeners = new Set();

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const emit = () => listeners.forEach((fn) => fn());

  /* ---------- Validación (datos guardados o importados) ---------- */

  function clean(raw) {
    if (!raw || !Array.isArray(raw.projects) || !Array.isArray(raw.tasks)) {
      throw new Error('Formato no reconocido');
    }
    const validId = (x) => x && typeof x.id === 'string' && x.id;
    const projects = raw.projects
      .filter((p) => validId(p) && typeof p.name === 'string' && p.name.trim())
      .map((p) => ({ id: p.id, name: p.name.trim(), color: Core.isColor(p.color) ? p.color : 'gris' }));
    const ids = new Set(projects.map((p) => p.id));
    const tasks = raw.tasks
      .filter((t) => validId(t) && typeof t.title === 'string' && t.title.trim())
      .map((t) => ({
        id: t.id,
        title: t.title.trim(),
        notes: typeof t.notes === 'string' ? t.notes : '',
        projectId: ids.has(t.projectId) ? t.projectId : null,
        color: Core.isColor(t.color) ? t.color : null,
        due: Core.isISO(t.due) ? t.due : null,
        star: t.star === true,
        done: Number.isFinite(t.done) ? t.done : null,
        created: Number.isFinite(t.created) ? t.created : Date.now(),
      }));
    return { projects, tasks };
  }

  /* ---------- Lectura y escritura ---------- */

  function load() {
    let raw;
    try {
      raw = localStorage.getItem(KEY);
    } catch (err) {
      console.error(err);
      problem = 'Este navegador no permite guardar datos: los cambios se perderán al cerrar la página.';
      return;
    }
    if (!raw) return;
    try {
      state = clean(JSON.parse(raw));
    } catch (err) {
      console.error(err);
      const backup = `${KEY}:danado-${Date.now()}`;
      problem = `No se pudieron leer tus tareas guardadas. Los datos originales siguen en este navegador como «${backup}».`;
      try {
        localStorage.setItem(backup, raw);
      } catch (err2) {
        console.error(err2);
        problem = 'No se pudieron leer tus tareas guardadas. No añadas nada todavía: se sobrescribirían.';
      }
    }
  }

  function commit(next) {
    state = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      problem = null;
    } catch (err) {
      console.error(err);
      problem = 'No se pudo guardar el último cambio. Exporta una copia antes de cerrar la página.';
    }
    emit();
  }

  // Otra pestaña cambió los datos.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    state = { projects: [], tasks: [] };
    load();
    emit();
  });

  /* ---------- Operaciones ---------- */

  const task = (id) => state.tasks.find((t) => t.id === id);
  const project = (id) => state.projects.find((p) => p.id === id);

  function addTask(data) {
    const t = {
      notes: '', projectId: null, color: null, due: null, star: false, done: null,
      ...data,
      id: uid(),
      created: Date.now(),
    };
    commit({ ...state, tasks: [...state.tasks, t] });
    return t;
  }

  function updateTask(id, patch) {
    commit({ ...state, tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  }

  // Las operaciones que borran devuelven una función para deshacer.
  function removeTask(id) {
    const old = task(id);
    commit({ ...state, tasks: state.tasks.filter((t) => t.id !== id) });
    return () => {
      if (!task(id)) commit({ ...state, tasks: [...state.tasks, { ...old, projectId: project(old.projectId) ? old.projectId : null }] });
    };
  }

  // Primer color que aún no usa ningún proyecto.
  function freeColor() {
    const used = new Set(state.projects.map((p) => p.color));
    const order = ['azul', 'verde', 'naranja', 'violeta', 'rosa', 'turquesa', 'rojo', 'amarillo', 'gris'];
    return order.find((c) => !used.has(c)) || order[state.projects.length % order.length];
  }

  function addProject({ name, color = freeColor() }) {
    const p = { id: uid(), name, color };
    commit({ ...state, projects: [...state.projects, p] });
    return p;
  }

  function updateProject(id, patch) {
    commit({ ...state, projects: state.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }

  // Las tareas del proyecto no se borran: quedan sin proyecto.
  function removeProject(id) {
    const index = state.projects.findIndex((p) => p.id === id);
    const old = state.projects[index];
    const orphans = new Set(state.tasks.filter((t) => t.projectId === id).map((t) => t.id));
    commit({
      projects: state.projects.filter((p) => p.id !== id),
      tasks: state.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null } : t)),
    });
    return () => {
      if (project(id)) return;
      commit({
        projects: state.projects.toSpliced(index, 0, old),
        tasks: state.tasks.map((t) => (orphans.has(t.id) && !t.projectId ? { ...t, projectId: id } : t)),
      });
    };
  }

  // Combina la copia con lo que ya hay; ante el mismo id gana la copia.
  function importData(raw) {
    const incoming = clean(raw);
    const before = state;
    const merge = (mine, theirs) => {
      const map = new Map(mine.map((x) => [x.id, x]));
      theirs.forEach((x) => map.set(x.id, x));
      return [...map.values()];
    };
    commit({
      projects: merge(state.projects, incoming.projects),
      tasks: merge(state.tasks, incoming.tasks),
    });
    return { count: incoming.tasks.length, undo: () => commit(before) };
  }

  load();

  return {
    get state() { return state; },
    get problem() { return problem; },
    subscribe: (fn) => listeners.add(fn),
    task, project, addTask, updateTask, removeTask,
    addProject, updateProject, removeProject, freeColor, importData,
  };
})();
