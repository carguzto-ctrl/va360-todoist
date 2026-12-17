'use strict';
// Estado de la aplicación y operaciones. Cada operación comprueba el permiso y lanza un Error con un
// mensaje para el usuario si no se puede hacer.
// El estado es inmutable: cada cambio crea objetos nuevos, y así la vista sabe qué fila cambió.
//
// Qué devuelven las operaciones:
//   add*     el registro creado
//   update*  { undo, unassigned }: cómo deshacer, y las tareas que se quedaron sin asignar por el cambio
//   remove*  una función para deshacer
// Cambiar o borrar algo que ya no existe no hace nada.
const createStore = ({ repository, session, files, cleanDelay = 10000 }) => {
  const MAX_FILE_SIZE = 25 * 1024 * 1024;
  let state = Model.empty();
  let loaded = false;
  let readable = false; // los últimos datos guardados se leyeron bien
  let writable = true; // guardar no puede pisar datos que no se han podido leer
  let problem = null; // mensaje para el usuario si no se puede leer o guardar
  const listeners = new Set();

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const emit = () => listeners.forEach((fn) => fn());
  const find = (collection, id) => state[collection].find((x) => x.id === id);

  /* ---------- Lectura y guardado ---------- */

  async function load() {
    try {
      state = await repository.load();
      if (!readable) problem = null; // antes no se podían leer y ahora sí
      readable = true;
      writable = true;
    } catch (err) {
      if (readable) {
        // Falló leer un cambio de otra pestaña: se sigue mostrando lo último que se leyó, y no se guarda
        // nada, porque se escribiría encima de ese cambio.
        writable = false;
        problem = `${err.message} Recarga la página: hasta entonces no se guardará ningún cambio.`;
      } else {
        state = Model.empty();
        writable = err.kept === true;
        problem = err.message;
      }
      readable = false;
    }
    loaded = true;
    closeStaleSession();
    emit();
  }

  // A quien se da de baja se le cierra la sesión.
  function closeStaleSession() {
    if (readable && !session.user) session.signOut();
  }

  function report(message) {
    if (problem === message) return;
    problem = message;
    emit();
  }

  /* ---------- Cambios ---------- */

  const del = (collection, id) => ({ type: 'del', collection, id });
  const put = (collection, record) => ({ type: 'put', collection, record });

  // Retoques para que todo siga cuadrando: lo que cuelga de algo borrado, y las tareas de quien ya no
  // puede tenerlas (perdió el acceso al proyecto, se dio de baja o pasó a invitado).
  function repairs(next) {
    const changes = Model.looseEnds(next);
    const sound = Model.withChanges(next, changes);
    const users = new Map(sound.users.map((u) => [u.id, u]));
    const unassigned = sound.tasks.filter((t) =>
      t.assigneeId && !Permissions.assignable(users.get(t.assigneeId), t.projectId, sound));
    changes.push(...unassigned.map((t) => put('tasks', { ...t, assigneeId: null })));
    return { changes, unassigned };
  }

  // El único sitio donde cambia el estado: aplica los cambios (ver Model.withChanges), guarda y avisa.
  function apply(requested) {
    if (!loaded) throw new Error('Los datos todavía se están cargando.');
    if (!writable) throw new Error(problem);
    const before = state;
    const requestedState = Model.withChanges(before, requested);
    const fixes = repairs(requestedState);
    const after = Model.withChanges(requestedState, fixes.changes);
    if (after.users.length && !after.users.some((u) => u.active && u.role === 'admin')) {
      throw new Error('Tiene que quedar al menos un Admin activo.');
    }
    const changes = [...requested, ...fixes.changes];
    state = after;
    repository.save(changes, state).then(() => report(null), (err) => report(err.message));
    closeStaleSession();
    emit();
    return { undo: () => revert(changes, before, after), unassigned: fixes.unassigned };
  }

  const UNCHANGED = { undo: () => {}, unassigned: [] };

  // Vuelve de `after` a `before`, registro a registro y respetando lo que haya cambiado entre tanto.
  // No comprueba permisos: lo ofrece quien acaba de hacer el cambio.
  function revert(changes, before, after) {
    const index = (list) => new Map(list.map((x) => [x.id, x]));
    const back = [];
    for (const collection of Model.COLLECTIONS) {
      const ids = new Set(changes.filter((c) => c.collection === collection).map((c) => c.id ?? c.record.id));
      if (!ids.size) continue;
      const was = index(before[collection]);
      const left = index(after[collection]);
      const now = index(state[collection]);
      before[collection].forEach((old, at) => {
        if (!ids.has(old.id)) return;
        const mine = left.get(old.id);
        const current = now.get(old.id);
        if (!mine && !current) back.push({ ...put(collection, old), at }); // se borró: vuelve a su sitio
        if (!mine || !current) return;
        // Se cambió: vuelven los campos que nadie ha tocado después.
        const keys = Object.keys(old).filter((k) => old[k] !== mine[k] && current[k] === mine[k]);
        if (!keys.length) return;
        back.push(put(collection, { ...current, ...Object.fromEntries(keys.map((k) => [k, old[k]])) }));
      });
      for (const id of ids) {
        if (!was.has(id) && now.has(id)) back.push(del(collection, id)); // se creó
      }
    }
    if (back.length) apply(back);
  }

  /* ---------- Operaciones comunes ---------- */

  const me = () => session.user?.id ?? null;
  const can = (action, subject) => Permissions.can(session.user, action, subject, state);

  function demand(action, subject) {
    if (!can(action, subject)) throw new Error(Permissions.denial(action));
  }

  const INCOMPLETE = {
    users: 'El usuario necesita un nombre.',
    projects: 'El proyecto necesita un nombre.',
    tasks: 'La tarea necesita un título.',
    subtasks: 'La subtarea necesita un título.',
    comments: 'El comentario está vacío.',
    attachments: 'El archivo necesita un nombre.',
  };
  function valid(collection, data) {
    const record = Model.normalize(collection, data);
    if (!record) throw new Error(INCOMPLETE[collection]);
    return record;
  }

  function create(collection, data) {
    const record = valid(collection, { ...data, id: uid(), created: Date.now() });
    apply([put(collection, record)]);
    return find(collection, record.id);
  }

  // Lo que se fija al crear el registro y no cambia después.
  const FIXED = ['id', 'created', 'taskId', 'authorId', 'creatorId'];
  function update(collection, old, patch) {
    const fixed = Object.fromEntries(FIXED.filter((k) => k in old).map((k) => [k, old[k]]));
    const record = valid(collection, { ...old, ...patch, ...fixed });
    if (Object.keys(record).every((k) => record[k] === old[k])) return UNCHANGED;
    return apply([put(collection, record)]);
  }

  const remove = (collection, id) => apply([del(collection, id)]).undo;

  const parentOf = (record) => find('tasks', record.taskId);
  function existingTask(id) {
    const t = find('tasks', id);
    if (!t) throw new Error('Esa tarea ya no existe.');
    return t;
  }

  /* ---------- Lo que ve el usuario ---------- */

  // Conserva los objetos y, si no cambian, también las listas.
  let seen = { state: null, user: null, value: null };
  function visible() {
    const user = session.user;
    if (seen.state !== state || seen.user !== user) {
      const value = Permissions.visible(user, state);
      const entries = value === state ? null : Model.COLLECTIONS.map((c) => [c, keep(seen.value?.[c], value[c])]);
      seen = { state, user, value: entries ? Object.fromEntries(entries) : state };
    }
    return seen.value;
  }

  // La lista anterior si tiene lo mismo que la nueva.
  const keep = (old, list) =>
    old && old.length === list.length && old.every((x, i) => x === list[i]) ? old : list;

  // Buscador de lo que cuelga de cada tarea. Se llama por cada fila en cada dibujo: solo vuelve a
  // indexar si la colección cambió.
  const NONE = Object.freeze([]);
  function byTask(collection) {
    let source = null;
    let index = new Map();
    return (taskId) => {
      const list = visible()[collection];
      if (list !== source) {
        source = list;
        const old = index;
        index = new Map();
        for (const x of [...list].sort((a, b) => a.created - b.created)) {
          if (index.has(x.taskId)) index.get(x.taskId).push(x);
          else index.set(x.taskId, [x]);
        }
        for (const [id, items] of index) index.set(id, keep(old.get(id), items));
      }
      return index.get(taskId) || NONE;
    };
  }

  const task = (id) => visible().tasks.find((t) => t.id === id);
  const project = (id) => visible().projects.find((p) => p.id === id);
  // Los usuarios se ven siempre: hacen falta para entrar y para saber quién hizo qué.
  const user = (id) => find('users', id);

  /* ---------- Colores ---------- */

  const COLOR_ORDER = ['azul', 'verde', 'naranja', 'violeta', 'rosa', 'turquesa', 'rojo', 'amarillo', 'gris'];
  // Primer color que aún no usa nadie de la lista.
  function firstFree(list) {
    const used = new Set(list.map((x) => x.color));
    return COLOR_ORDER.find((c) => !used.has(c)) || COLOR_ORDER[list.length % COLOR_ORDER.length];
  }
  const freeColor = () => firstFree(state.projects);
  const freeUserColor = () => firstFree(state.users);

  /* ---------- Usuarios ---------- */

  // El primero es Admin, se pida lo que se pida. Al crearlo la aplicación deja de estar abierta a todos:
  // quien lo crea tiene que entrar a continuación con Session.signIn(id).
  function addUser({ name, color = freeUserColor(), role = 'member' }) {
    demand('user.manage');
    return create('users', { name, color, role: state.users.length ? role : 'admin', active: true });
  }

  // Los usuarios no se borran: se dan de baja con { active: false }.
  function updateUser(id, patch) {
    const old = find('users', id);
    if (!old) return UNCHANGED;
    demand('user.manage');
    return update('users', old, patch);
  }

  /* ---------- Proyectos ---------- */

  function addProject({ name, color = freeColor(), icon = null }) {
    demand('project.create');
    return create('projects', { name, color, icon, ownerId: me() });
  }

  function updateProject(id, patch) {
    const old = find('projects', id);
    if (!old) return UNCHANGED;
    demand('project.edit', old);
    return update('projects', old, patch);
  }

  // Las tareas del proyecto no se borran: quedan sin proyecto.
  function removeProject(id) {
    const old = find('projects', id);
    if (!old) return UNCHANGED.undo;
    demand('project.delete', old);
    return remove('projects', id);
  }

  // Usuarios activos a los que se ha dado acceso. Aparte, siempre lo ven su dueño (ownerId) y los Admin.
  function projectMembers(projectId) {
    const ids = new Set(visible().memberships.filter((m) => m.projectId === projectId).map((m) => m.userId));
    return state.users.filter((u) => u.active && ids.has(u.id));
  }

  // userIds: la lista completa de quienes tendrán acceso. No afecta al acceso de quienes están de baja.
  function setProjectMembers(projectId, userIds) {
    const target = find('projects', projectId);
    if (!target) return UNCHANGED;
    demand('project.members', target);
    if (!userIds.every((id) => user(id)?.active)) throw new Error('Alguna de esas personas ya no está en el equipo.');
    const wanted = new Set(userIds);
    const current = state.memberships.filter((m) => m.projectId === projectId && user(m.userId).active);
    const already = new Set(current.map((m) => m.userId));
    const changes = [
      ...current.filter((m) => !wanted.has(m.userId)).map((m) => del('memberships', m.id)),
      ...[...wanted].filter((id) => !already.has(id)).map((userId) =>
        put('memberships', { id: Model.membershipId(projectId, userId), projectId, userId })),
    ];
    return changes.length ? apply(changes) : UNCHANGED;
  }

  /* ---------- Tareas ---------- */

  // A quién se le puede asignar. Se le pasa una tarea, aunque aún no exista ({ projectId } basta), o
  // directamente el id del proyecto; null o nada: sin proyecto. No admite el id de una tarea.
  function assignableUsers(target = null) {
    const projectId = target && typeof target === 'object' ? target.projectId : target;
    return state.users.filter((u) => Permissions.assignable(u, projectId, state));
  }

  function demandAssignable(userId, projectId) {
    if (userId && !Permissions.assignable(user(userId), projectId, state)) {
      throw new Error('A esa persona no se le puede asignar esta tarea.');
    }
  }

  function addTask(data) {
    const draft = { ...data, creatorId: me() };
    demand('task.create', draft);
    if (draft.assigneeId) demand('task.assign', draft);
    demandAssignable(draft.assigneeId, draft.projectId);
    return create('tasks', draft);
  }

  // Si al cambiarla de proyecto la persona asignada no puede verlo, queda sin asignar.
  function updateTask(id, patch) {
    const old = find('tasks', id);
    if (!old) return UNCHANGED;
    demand('task.edit', old);
    const next = { ...old, ...patch };
    if (next.projectId !== old.projectId) demand('task.create', next);
    if (next.assigneeId !== old.assigneeId) {
      demand('task.assign', old);
      demandAssignable(next.assigneeId, next.projectId);
    }
    return update('tasks', old, patch);
  }

  // Con ella se borran sus subtareas, comentarios y adjuntos.
  function removeTask(id) {
    const old = find('tasks', id);
    if (!old) return UNCHANGED.undo;
    demand('task.delete', old);
    return remove('tasks', id);
  }

  /* ---------- Subtareas ---------- */

  function addSubtask(taskId, { title }) {
    demand('task.edit', existingTask(taskId));
    return create('subtasks', { taskId, title, done: null });
  }

  function updateSubtask(id, patch) {
    const old = find('subtasks', id);
    if (!old) return UNCHANGED;
    demand('task.edit', parentOf(old));
    return update('subtasks', old, patch);
  }

  function removeSubtask(id) {
    const old = find('subtasks', id);
    if (!old) return UNCHANGED.undo;
    demand('task.edit', parentOf(old));
    return remove('subtasks', id);
  }

  /* ---------- Comentarios ---------- */

  // Sin usuarios creados, el autor es null.
  function addComment(taskId, text) {
    demand('comment.create', existingTask(taskId));
    return create('comments', { taskId, authorId: me(), text, edited: null });
  }

  function updateComment(id, text) {
    const old = find('comments', id);
    if (!old) return UNCHANGED;
    demand('comment.edit', old);
    if (valid('comments', { ...old, text }).text === old.text) return UNCHANGED;
    return update('comments', old, { text, edited: Date.now() });
  }

  function removeComment(id) {
    const old = find('comments', id);
    if (!old) return UNCHANGED.undo;
    demand('comment.delete', old);
    return remove('comments', id);
  }

  /* ---------- Adjuntos ---------- */

  async function addAttachment(taskId, file) {
    const allowed = () => demand('task.edit', existingTask(taskId));
    allowed();
    if (file.size > MAX_FILE_SIZE) throw new Error(`«${file.name}» pesa demasiado: el máximo son 25 MB.`);
    const attachment = valid('attachments', {
      id: uid(), taskId, authorId: me(), name: file.name, type: file.type, size: file.size, created: Date.now(),
    });
    await files.put(attachment.id, file);
    allowed(); // mientras se guardaba pudo cambiar algo; el archivo sobrante se limpia en el próximo arranque
    apply([put('attachments', attachment)]);
    return find('attachments', attachment.id);
  }

  // El archivo se conserva hasta el próximo arranque, por si se deshace.
  function removeAttachment(id) {
    const old = find('attachments', id);
    if (!old) return UNCHANGED.undo;
    demand('task.edit', parentOf(old));
    return remove('attachments', id);
  }

  // Contenido de un adjunto, o null si el archivo no está en este navegador (p. ej. vino en una copia).
  async function attachmentBlob(id) {
    const attachment = find('attachments', id);
    if (!attachment) return null;
    demand('task.view', parentOf(attachment));
    return files.get(id);
  }

  // Elimina los archivos sin adjunto. La espera deja tiempo a que otra pestaña termine de añadir uno o
  // deshaga un borrado. Con datos ilegibles o por recuperar no se toca nada: quizá sus archivos hagan falta.
  async function cleanFiles() {
    const safe = () => readable && !repository.damaged;
    const orphansOf = (ids) => {
      const kept = new Set(state.attachments.map((a) => a.id));
      return ids.filter((id) => !kept.has(id));
    };
    if (!safe()) return;
    const candidates = orphansOf(await files.keys());
    if (!candidates.length) return;
    await new Promise((resolve) => setTimeout(resolve, cleanDelay));
    if (!safe()) return;
    for (const id of orphansOf(candidates)) await files.remove(id);
  }

  /* ---------- Copias ---------- */

  // Combina la copia con lo que ya hay; ante el mismo id gana la copia. Lo que la copia no dice de un
  // registro (una de la primera versión no sabe de asignaciones ni de iconos) se queda como estaba.
  function importData(raw) {
    demand('data.import');
    const incoming = Model.clean(raw);
    const combined = Model.empty();
    for (const c of Model.COLLECTIONS) {
      const records = new Map(state[c].map((x) => [x.id, x]));
      const copies = Array.isArray(raw[c]) ? raw[c] : [];
      for (const x of copies) if (x?.id) records.set(x.id, { ...records.get(x.id), ...x });
      combined[c] = [...records.values()];
    }
    const merged = Model.clean(combined);
    const { undo } = apply(Model.COLLECTIONS.flatMap((c) => {
      const ids = new Set(incoming[c].map((x) => x.id));
      return merged[c].filter((x) => ids.has(x.id)).map((x) => put(c, x));
    }));
    return { count: incoming.tasks.length, undo };
  }

  // Todos los datos, sin el contenido de los adjuntos (lo da attachmentBlob).
  function exportData() {
    demand('data.export');
    return state;
  }

  /* ---------- Arranque ---------- */

  session.lookup(user);
  session.subscribe(emit);
  repository.subscribe(load);
  const ready = load();
  ready.then(cleanFiles).catch((err) => console.warn('No se pudieron limpiar los archivos sobrantes', err));

  return {
    ready,
    get state() { return state; }, // completo; para mostrar, `visible`
    get visible() { return visible(); },
    get problem() { return problem; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    can,
    user, addUser, updateUser, freeUserColor,
    project, addProject, updateProject, removeProject, projectMembers, setProjectMembers, freeColor,
    task, addTask, updateTask, removeTask, assignableUsers,
    subtasksOf: byTask('subtasks'), addSubtask, updateSubtask, removeSubtask,
    commentsOf: byTask('comments'), addComment, updateComment, removeComment,
    attachmentsOf: byTask('attachments'), addAttachment, removeAttachment, attachmentBlob, MAX_FILE_SIZE,
    importData, exportData,
  };
};

const Store = createStore({ repository: Repository, session: Session, files: Files });
