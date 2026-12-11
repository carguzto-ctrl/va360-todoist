'use strict';
suite('Equipo');
// Store con usuarios: gestión, accesos, asignación y permisos. Los datos, en teamData (helpers.js).

/* ---------- Usuarios ---------- */

test('el primer usuario es Admin, y a partir de él hay que entrar', async () => {
  const { store, session } = await newApp();
  store.addTask({ title: 'De antes' });
  const first = store.addUser({ name: ' Ana ', role: 'guest' });
  equal({ ...first, created: 0 }, { id: first.id, name: 'Ana', color: 'azul', role: 'admin', active: true, created: 0 });
  equal([store.can('task.create'), store.visible.tasks.length, store.visible.users.length], [false, 0, 1]);
  throws(() => store.addUser({ name: 'Intruso' }), /No tienes permiso/);
  session.signIn(first.id);
  equal(store.visible.tasks.length, 1);
  const second = store.addUser({ name: 'Luis' });
  equal([second.role, second.color], ['member', 'verde']);
  equal(store.addUser({ name: 'Iván', role: 'guest', color: 'rojo' }).role, 'guest');
  equal(store.freeUserColor(), 'naranja');
  throws(() => store.addUser({ name: ' ' }), /necesita un nombre/);
});

test('siempre queda un Admin activo', async () => {
  const { store } = await newTeam('ana');
  for (const patch of [{ active: false }, { role: 'member' }, { role: 'guest' }]) {
    const before = store.state;
    throws(() => store.updateUser('ana', patch), /al menos un Admin activo/);
    ok(store.state === before);
  }
  const { undo } = store.updateUser('luis', { role: 'admin' });
  store.updateUser('ana', { role: 'member' });
  throws(undo, /al menos un Admin activo/);
  equal(store.user('luis').role, 'admin');
});

test('dar de baja y reactivar', async () => {
  const { store } = await newTeam('ana');
  const { undo, unassigned } = store.updateUser('eva', { active: false });
  equal(store.user('eva').active, false);
  equal(ids(unassigned), ['pintar']);
  equal(store.task('pintar').assigneeId, null);
  equal(ids(store.projectMembers('casa')), ['ivan'], 'no cuenta como miembro');
  undo();
  equal([store.user('eva').active, store.task('pintar').assigneeId], [true, 'eva']);

  store.updateUser('eva', { active: false });
  store.updateUser('eva', { active: true });
  equal(ids(store.projectMembers('casa')), ['eva', 'ivan'], 'recupera sus accesos');
  equal(store.task('pintar').assigneeId, null, 'pero no las tareas que ya se soltaron');
});

test('pasar a invitado suelta sus tareas', async () => {
  const { store } = await newTeam('ana');
  equal(ids(store.updateUser('olga', { role: 'guest' }).unassigned), ['suelta']);
  equal(store.task('suelta').assigneeId, null);
});

test('dejar de ser Admin suelta las tareas de proyectos que ya no ve', async () => {
  const { store } = await newTeam('ana');
  store.updateUser('luis', { role: 'admin' });
  store.updateTask('portada', { assigneeId: 'luis' });
  const { undo, unassigned } = store.updateUser('luis', { role: 'member' });
  equal(ids(unassigned), ['portada']);
  undo();
  equal([store.user('luis').role, store.task('portada').assigneeId], ['admin', 'luis']);
});

test('cambiar de nombre no suelta nada', async () => {
  const { store } = await newTeam('ana');
  equal(store.updateUser('eva', { name: 'Eva María' }).unassigned, []);
  equal(store.task('pintar').assigneeId, 'eva');
});

/* ---------- Accesos a proyectos ---------- */

test('el dueño de un proyecto es quien lo crea', async () => {
  const { store } = await newTeam('olga');
  const p = store.addProject({ name: 'Huerto' });
  equal(p.ownerId, 'olga');
  ok(store.can('project.edit', p));
  equal(ids(store.visible.projects), [p.id]);
});

test('dar y quitar acceso', async () => {
  const { store, session } = await newTeam('luis');
  equal(ids(store.projectMembers('casa')), ['eva', 'ivan']);
  store.setProjectMembers('casa', ['ivan', 'olga', 'olga']);
  equal(ids(store.projectMembers('casa')), ['ivan', 'olga']);
  equal(ids(store.state.memberships), ['casa:ivan', 'casa:rita', 'casa:olga'], 'el de quien está de baja se conserva');
  session.signIn('olga');
  equal(ids(store.visible.projects), ['casa']);
  session.signIn('eva');
  equal(ids(store.visible.projects), []);
});

test('quitar el acceso suelta sus tareas, y deshacer lo restaura todo', async () => {
  const { store } = await newTeam('luis');
  const before = store.state;
  const { undo, unassigned } = store.setProjectMembers('casa', ['ivan']);
  equal(ids(unassigned), ['pintar']);
  equal(store.task('pintar').assigneeId, null);
  undo();
  equal(store.state, before);
});

test('deshacer no pisa una asignación hecha después', async () => {
  const { store } = await newTeam('luis');
  const { undo } = store.setProjectMembers('casa', ['ivan']);
  store.updateTask('pintar', { assigneeId: 'luis' });
  undo();
  equal(store.task('pintar').assigneeId, 'luis');
  ok(ids(store.projectMembers('casa')).includes('eva'));
});

test('no se da acceso a quien no está en el equipo, y poner lo mismo no cambia nada', async () => {
  const { store } = await newTeam('luis');
  const before = store.state;
  throws(() => store.setProjectMembers('casa', ['eva', 'nadie']), /ya no está en el equipo/);
  throws(() => store.setProjectMembers('casa', ['rita']), /ya no está en el equipo/);
  equal(store.setProjectMembers('casa', ['ivan', 'eva']).unassigned, []);
  ok(store.state === before);
});

test('cambiar el dueño quita el acceso al anterior', async () => {
  const { store } = await newTeam('ana');
  store.updateTask('pintar', { assigneeId: 'luis' });
  const { undo, unassigned } = store.updateProject('casa', { ownerId: 'eva' });
  equal(ids(unassigned), ['pintar']);
  undo();
  equal([store.project('casa').ownerId, store.task('pintar').assigneeId], ['luis', 'luis']);
});

test('borrar un proyecto borra sus accesos, y deshacer los recupera', async () => {
  const { store } = await newTeam('luis');
  const before = store.state;
  const undo = store.removeProject('casa');
  equal(store.state.memberships, []);
  equal(store.state.tasks.filter((t) => t.projectId === 'casa'), []);
  equal(store.state.tasks.find((t) => t.id === 'pintar').assigneeId, 'eva', 'sin proyecto la puede seguir teniendo');
  undo();
  equal(store.state, before);
});

/* ---------- Asignación ---------- */

test('a quién se puede asignar: por tarea, por proyecto o sin proyecto', async () => {
  const { store } = await newTeam('ana');
  equal(ids(store.assignableUsers(store.task('pintar'))), ['ana', 'luis', 'eva']);
  equal(ids(store.assignableUsers({ projectId: 'casa' })), ['ana', 'luis', 'eva'], 'una que aún no existe');
  equal(ids(store.assignableUsers('casa')), ['ana', 'luis', 'eva']);
  equal(ids(store.assignableUsers('web')), ['ana']);
  for (const none of [null, undefined, '', {}, { projectId: null }]) {
    equal(ids(store.assignableUsers(none)), ['ana', 'luis', 'eva', 'olga']);
  }
  equal((await newApp()).store.assignableUsers(null), []);
});

test('asignar al crear y al cambiar', async () => {
  const { store } = await newTeam('luis');
  const t = store.addTask({ title: 'Barrer', projectId: 'casa', assigneeId: 'eva' });
  equal([t.creatorId, t.assigneeId], ['luis', 'eva']);
  store.updateTask(t.id, { assigneeId: 'luis' });
  equal(store.task(t.id).assigneeId, 'luis');
  const { undo, unassigned } = store.updateTask(t.id, { assigneeId: null });
  equal(unassigned, [], 'lo pidió quien la cambió');
  undo();
  equal(store.task(t.id).assigneeId, 'luis');
});

test('no se asigna a quien no puede tenerla', async () => {
  const { store } = await newTeam('ana');
  const before = store.state;
  for (const assigneeId of ['olga', 'ivan', 'rita', 'nadie']) {
    throws(() => store.addTask({ title: 'x', projectId: 'casa', assigneeId }), /no se le puede asignar/);
    throws(() => store.updateTask('limpiar', { assigneeId }), /no se le puede asignar/);
  }
  throws(() => store.updateTask('pintar', { projectId: 'web', assigneeId: 'luis' }), /no se le puede asignar/);
  ok(store.state === before);
  store.updateTask('pintar', { projectId: null, assigneeId: 'olga' });
  equal(store.task('pintar').assigneeId, 'olga', 'cuenta el proyecto al que va');
});

test('cambiar de proyecto suelta la tarea si su persona no lo ve', async () => {
  const { store } = await newTeam('ana');
  const { undo, unassigned } = store.updateTask('pintar', { projectId: 'web', assigneeId: 'eva', title: 'Pintar web' });
  equal(ids(unassigned), ['pintar']);
  equal([store.task('pintar').projectId, store.task('pintar').assigneeId], ['web', null]);
  undo();
  equal(store.task('pintar'), teamData().tasks[0]);
});

/* ---------- Permisos ---------- */

// Todo lo que cambia datos, sobre el proyecto «Casa» y su tarea «Pintar».
const OPERATIONS = {
  addTask: (s) => s.addTask({ title: 'x', projectId: 'casa' }),
  updateTask: (s) => s.updateTask('pintar', { done: 1 }),
  removeTask: (s) => s.removeTask('pintar'),
  addSubtask: (s) => s.addSubtask('pintar', { title: 'x' }),
  updateSubtask: (s) => s.updateSubtask('s1', { done: 1 }),
  removeSubtask: (s) => s.removeSubtask('s1'),
  addComment: (s) => s.addComment('pintar', 'x'),
  updateComment: (s) => s.updateComment('c1', 'x'),
  removeComment: (s) => s.removeComment('c1'),
  removeAttachment: (s) => s.removeAttachment('a1'),
  addProject: (s) => s.addProject({ name: 'x' }),
  updateProject: (s) => s.updateProject('casa', { name: 'x' }),
  removeProject: (s) => s.removeProject('casa'),
  setProjectMembers: (s) => s.setProjectMembers('casa', []),
  addUser: (s) => s.addUser({ name: 'x' }),
  updateUser: (s) => s.updateUser('eva', { name: 'x' }),
  importData: (s) => s.importData(teamData()),
  exportData: (s) => s.exportData(),
};
const WORK = ['addTask', 'updateTask', 'removeTask', 'addSubtask', 'updateSubtask', 'removeSubtask', 'removeAttachment'];
const ALLOWED = {
  ana: Object.keys(OPERATIONS).filter((name) => name !== 'updateComment'), // el comentario c1 es de ivan
  luis: [...WORK, 'addComment', 'addProject', 'updateProject', 'removeProject', 'setProjectMembers'],
  eva: [...WORK, 'addComment', 'addProject'],
  ivan: ['addComment', 'updateComment', 'removeComment'],
  olga: ['addProject'],
  null: [],
};
for (const [who, allowed] of Object.entries(ALLOWED)) {
  for (const [name, operation] of Object.entries(OPERATIONS)) {
    const can = allowed.includes(name);
    test(`${who === 'null' ? 'sin sesión' : who} ${can ? 'puede' : 'no puede'} ${name}`, async () => {
      const { store, session } = await newTeam(null);
      if (who !== 'null') session.signIn(who);
      const before = store.state;
      if (can) {
        operation(store);
      } else {
        throws(() => operation(store), /^No tienes permiso para .+\.$/);
        ok(store.state === before);
      }
    });
  }
}

test('nadie mueve una tarea a un proyecto que no ve', async () => {
  const { store } = await newTeam('eva');
  throws(() => store.updateTask('pintar', { projectId: 'web' }), /No tienes permiso/);
  store.updateTask('limpiar', { projectId: null });
  equal(store.task('limpiar'), undefined, 'al sacarla del proyecto deja de verla quien ni la creó ni la tiene');
});

test('can usa el usuario de la sesión', async () => {
  const { store, session } = await newTeam('ivan');
  const t = store.task('pintar');
  equal([store.can('task.view', t), store.can('task.edit', t), store.can('comment.create', t)], [true, false, true]);
  session.signIn('eva');
  equal(store.can('task.edit', t), true);
  throws(() => store.can('volar', t), /Acción desconocida/);
});

/* ---------- Lo que ve cada uno ---------- */

test('task, project y lo que cuelga de ellos: solo lo visible', async () => {
  const { store } = await newTeam('olga');
  equal([store.task('pintar'), store.project('casa')], [undefined, undefined]);
  equal([store.subtasksOf('pintar'), store.commentsOf('pintar'), store.attachmentsOf('pintar')], [[], [], []]);
  equal(store.projectMembers('casa'), []);
  equal(store.user('luis').name, 'Luis');
  equal(ids(store.visible.tasks), ['suelta']);
});

test('visible se calcula una vez por estado y usuario', async () => {
  const { store, session } = await newTeam('eva');
  const seen = store.visible;
  ok(store.visible === seen);
  session.signIn('olga');
  ok(store.visible !== seen);
});

test('visible conserva los objetos, y las listas que no cambian', async () => {
  const { store } = await newTeam('eva');
  const before = store.visible;
  store.updateTask('pintar', { title: 'x' });
  const after = store.visible;
  ok(after.tasks !== before.tasks && after.tasks[1] === before.tasks[1]);
  for (const c of ['projects', 'memberships', 'subtasks', 'comments', 'attachments']) ok(after[c] === before[c], c);
});

test('las listas de cada tarea siguen a quien tiene la sesión', async () => {
  const { store, session } = await newTeam('eva');
  equal(ids(store.subtasksOf('pintar')), ['s1', 's2']);
  session.signIn('olga');
  equal(store.subtasksOf('pintar'), []);
  session.signIn('ana');
  equal(ids(store.subtasksOf('pintar')), ['s1', 's2']);
});
