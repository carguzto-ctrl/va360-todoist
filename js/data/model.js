'use strict';
// Forma de los datos: qué colecciones hay, qué campos tiene cada registro y cómo se relacionan.
// Lógica pura. Cada colección es plana y con claves ajenas, como lo será su tabla en la base de datos.
const Model = (() => {
  // Prefijo de todo lo que se guarda en este navegador. Las pruebas fijan otro para no tocar datos reales.
  const PREFIX = window.ALDIA_PREFIX || 'aldia';

  const ROLES = [
    { key: 'admin', name: 'Admin' },
    { key: 'member', name: 'Miembro' },
    { key: 'guest', name: 'Invitado' },
  ];
  const isRole = (key) => ROLES.some((r) => r.key === key);

  const COLLECTIONS = ['users', 'projects', 'memberships', 'tasks', 'subtasks', 'comments', 'attachments'];
  const empty = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
  const membershipId = (projectId, userId) => `${projectId}:${userId}`;

  /* ---------- Registros ---------- */

  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const ref = (v) => (typeof v === 'string' && v ? v : null);
  const time = (v) => (Number.isFinite(v) ? v : null);
  const created = (v) => time(v) ?? Date.now();

  // Cada función devuelve el registro con sus campos y nada más, o algo falso si le falta lo imprescindible.
  // Un campo que no esté aquí se pierde al recargar.
  const RECORDS = {
    users: (u) => text(u.name) && {
      id: u.id,
      name: text(u.name),
      color: Core.isColor(u.color) ? u.color : 'gris',
      role: isRole(u.role) ? u.role : 'guest', // ante la duda, el que menos puede hacer
      active: u.active !== false,
      created: created(u.created),
    },
    projects: (p) => text(p.name) && {
      id: p.id,
      name: text(p.name),
      color: Core.isColor(p.color) ? p.color : 'gris',
      icon: text(p.icon) || null,
      ownerId: ref(p.ownerId),
    },
    memberships: (m) => ref(m.projectId) && ref(m.userId) && {
      id: membershipId(m.projectId, m.userId),
      projectId: m.projectId,
      userId: m.userId,
    },
    tasks: (t) => text(t.title) && {
      id: t.id,
      title: text(t.title),
      notes: typeof t.notes === 'string' ? t.notes : '',
      projectId: ref(t.projectId),
      color: Core.isColor(t.color) ? t.color : null,
      due: Core.isISO(t.due) ? t.due : null,
      star: t.star === true,
      done: time(t.done),
      created: created(t.created),
      assigneeId: ref(t.assigneeId),
      creatorId: ref(t.creatorId),
    },
    subtasks: (s) => ref(s.taskId) && text(s.title) && {
      id: s.id,
      taskId: s.taskId,
      title: text(s.title),
      done: time(s.done),
      created: created(s.created),
    },
    comments: (c) => ref(c.taskId) && text(c.text) && {
      id: c.id,
      taskId: c.taskId,
      authorId: ref(c.authorId),
      text: text(c.text),
      created: created(c.created),
      edited: time(c.edited),
    },
    attachments: (a) => ref(a.taskId) && text(a.name) && {
      id: a.id,
      taskId: a.taskId,
      authorId: ref(a.authorId),
      name: text(a.name),
      type: text(a.type),
      size: a.size >= 0 && Number.isFinite(a.size) ? a.size : 0,
      created: created(a.created),
    },
  };

  // Registro válido con solo sus campos, o null.
  const normalize = (collection, raw) => (ref(raw?.id) && RECORDS[collection](raw)) || null;

  /* ---------- Relaciones ---------- */

  // required: sin ese registro este no tiene sentido y se borra con él; si no, la clave queda a null.
  const REFERENCES = [
    { from: 'projects', key: 'ownerId', to: 'users' },
    { from: 'memberships', key: 'projectId', to: 'projects', required: true },
    { from: 'memberships', key: 'userId', to: 'users', required: true },
    { from: 'tasks', key: 'projectId', to: 'projects' },
    { from: 'tasks', key: 'assigneeId', to: 'users' },
    { from: 'tasks', key: 'creatorId', to: 'users' },
    { from: 'subtasks', key: 'taskId', to: 'tasks', required: true },
    { from: 'comments', key: 'taskId', to: 'tasks', required: true },
    { from: 'comments', key: 'authorId', to: 'users' },
    { from: 'attachments', key: 'taskId', to: 'tasks', required: true },
    { from: 'attachments', key: 'authorId', to: 'users' },
  ];

  // Cambios que hacen falta para que ninguna clave ajena apunte a algo que no existe.
  function looseEnds(state) {
    const ids = Object.fromEntries(COLLECTIONS.map((c) => [c, new Set(state[c].map((x) => x.id))]));
    return COLLECTIONS.flatMap((collection) => {
      const references = REFERENCES.filter((r) => r.from === collection);
      return state[collection].flatMap((record) => {
        const broken = references.filter(({ key, to }) => record[key] !== null && !ids[to].has(record[key]));
        if (!broken.length) return [];
        if (broken.some((r) => r.required)) return [{ type: 'del', collection, id: record.id }];
        const cleared = Object.fromEntries(broken.map((r) => [r.key, null]));
        return [{ type: 'put', collection, record: { ...record, ...cleared } }];
      });
    });
  }

  /* ---------- Cambios ---------- */

  // Estado nuevo con los cambios aplicados; el recibido no se toca. Un cambio es:
  //   { type: 'put', collection, record, at? }  crea o sustituye (at: posición, solo si se crea)
  //   { type: 'del', collection, id }
  function withChanges(state, changes) {
    const next = { ...state };
    const indexes = new Map(); // colección → (id → posición): una copia puede traer miles de registros
    for (const { type, collection, record, id = record.id, at } of changes) {
      if (next[collection] === state[collection]) next[collection] = [...state[collection]];
      const list = next[collection];
      if (type === 'del') {
        const i = list.findIndex((x) => x.id === id);
        if (i >= 0) list.splice(i, 1);
        indexes.delete(collection); // los demás se han movido
        continue;
      }
      if (!indexes.has(collection)) indexes.set(collection, new Map(list.map((x, i) => [x.id, i])));
      const index = indexes.get(collection);
      if (index.has(id)) list[index.get(id)] = record;
      else if (at === undefined) index.set(id, list.push(record) - 1);
      else {
        list.splice(at, 0, record);
        indexes.delete(collection);
      }
    }
    return next;
  }

  /* ---------- Validación (datos guardados o importados) ---------- */

  // Si hay usuarios y ninguno puede administrar, nadie podría arreglarlo desde la aplicación.
  function withAdmin(users) {
    if (!users.length || users.some((u) => u.active && u.role === 'admin')) return users;
    const chosen = users.find((u) => u.role === 'admin') || users.find((u) => u.active) || users[0];
    return users.map((u) => (u === chosen ? { ...u, role: 'admin', active: true } : u));
  }

  // Estado válido a partir de datos de cualquier versión: la primera solo tenía proyectos y tareas.
  function clean(raw) {
    if (!raw || !Array.isArray(raw.projects) || !Array.isArray(raw.tasks)) {
      throw new Error('Formato no reconocido');
    }
    const state = empty();
    for (const c of COLLECTIONS) {
      const records = (Array.isArray(raw[c]) ? raw[c] : []).map((r) => normalize(c, r)).filter(Boolean);
      state[c] = [...new Map(records.map((r) => [r.id, r])).values()];
    }
    state.users = withAdmin(state.users);
    return withChanges(state, looseEnds(state));
  }

  return {
    PREFIX, ROLES, COLLECTIONS, empty, membershipId, normalize, looseEnds, withChanges, clean,
  };
})();
