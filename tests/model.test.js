'use strict';
suite('Model');

const V1 = {
  projects: [{ id: 'p1', name: 'Casa', color: 'verde' }, { id: 'p2', name: 'Trabajo', color: 'azul' }],
  tasks: [
    { id: 't1', title: 'Pagar la luz', notes: 'a\nb', projectId: 'p1', color: 'rojo', due: '2026-02-28', star: true, done: null, created: 10 },
    { id: 't2', title: 'Hecha', notes: '', projectId: null, color: null, due: null, star: false, done: 99, created: 11 },
  ],
};

test('los datos de la primera versión se conservan enteros', () => {
  const state = Model.clean(V1);
  equal(Object.keys(state), Model.COLLECTIONS);
  equal(state.projects, V1.projects.map((p) => ({ ...p, icon: null, ownerId: null })));
  equal(state.tasks, V1.tasks.map((t) => ({ ...t, assigneeId: null, creatorId: null })));
  for (const c of ['users', 'memberships', 'subtasks', 'comments', 'attachments']) equal(state[c], [], c);
});

test('los datos actuales pasan sin cambios, y limpiarlos dos veces da lo mismo', () => {
  equal(Model.clean(teamData()), teamData());
  equal(Model.clean(Model.clean(V1)), Model.clean(V1));
});

test('rechaza lo que no son datos de Al día', () => {
  for (const bad of [null, undefined, 3, 'x', [], {}, { projects: [] }, { tasks: [] }, { projects: {}, tasks: [] }]) {
    throws(() => Model.clean(bad), /Formato no reconocido/);
  }
});

test('descarta registros inválidos y campos desconocidos', () => {
  const state = Model.clean({
    projects: [{ id: 'p', name: ' Casa ', color: 'fucsia', icon: 7, extra: 1 }, { id: '', name: 'x' }, { id: 'q', name: ' ' }, null, 'x'],
    tasks: [
      { id: 't', title: ' Hola ', notes: 5, color: 'x', due: '2026-02-30', star: 'sí', done: 'ayer', created: 3, extra: 1 },
      { id: 7, title: 'x' }, { id: 'u' }, undefined,
    ],
    users: 'no es una lista',
    subtasks: [{ id: 's', taskId: 't', title: '' }, { id: 's2', title: 'sin tarea' }, { id: 's3', taskId: 't', title: 'Vale', created: 1 }],
    comments: [{ id: 'c', taskId: 't', text: '  ' }, { id: 'c2', taskId: 't', text: ' Hola ', created: 1, authorId: 4 }],
    attachments: [{ id: 'a', taskId: 't', name: 'f.pdf', size: -1, created: 1 }, { id: 'b', taskId: 't' }],
    memberships: [{ id: 'm', projectId: 'p' }],
  });
  equal(state.projects, [{ id: 'p', name: 'Casa', color: 'gris', icon: null, ownerId: null }]);
  equal(state.tasks, [{
    id: 't', title: 'Hola', notes: '', projectId: null, color: null, due: null, star: false, done: null, created: 3,
    assigneeId: null, creatorId: null,
  }]);
  equal(state.users, []);
  equal(state.subtasks, [{ id: 's3', taskId: 't', title: 'Vale', done: null, created: 1 }]);
  equal(state.comments, [{ id: 'c2', taskId: 't', authorId: null, text: 'Hola', created: 1, edited: null }]);
  equal(state.attachments, [{ id: 'a', taskId: 't', authorId: null, name: 'f.pdf', type: '', size: 0, created: 1 }]);
  equal(state.memberships, []);
});

test('las claves ajenas colgantes quedan a null, o el registro fuera si no tiene sentido sin ellas', () => {
  const data = teamData();
  data.users = data.users.filter((u) => u.id !== 'eva');
  data.projects = data.projects.filter((p) => p.id !== 'web');
  data.tasks = data.tasks.filter((t) => t.id !== 'limpiar');
  data.subtasks.push({ id: 's9', taskId: 'limpiar', title: 'x', done: null, created: 1 });
  const state = Model.clean(data);
  const find = (c, id) => state[c].find((x) => x.id === id);
  equal(find('tasks', 'pintar').assigneeId, null);
  equal(find('tasks', 'portada').projectId, null);
  equal(find('comments', 'c2').authorId, null, 'el comentario sigue aunque falte su autor');
  ok(!find('memberships', 'casa:eva'));
  ok(!find('subtasks', 's9'));
});

test('un id repetido cuenta una vez', () => {
  const state = Model.clean({ projects: [], tasks: [{ id: 't', title: 'Uno' }, { id: 't', title: 'Dos' }] });
  equal(state.tasks.map((t) => t.title), ['Dos']);
});

test('un rol desconocido es el que menos puede, y un usuario sin «active» está activo', () => {
  const [, user] = Model.clean({
    projects: [], tasks: [], users: [{ id: 'a', name: 'Ana', role: 'admin' }, { id: 'b', name: 'Bea', role: 'jefa' }],
  }).users;
  equal([user.role, user.active], ['guest', true]);
});

test('siempre hay un Admin activo', () => {
  const admins = (users) =>
    ids(Model.clean({ projects: [], tasks: [], users }).users.filter((u) => u.active && u.role === 'admin'));
  equal(admins([{ id: 'a', name: 'A', role: 'member' }, { id: 'b', name: 'B', role: 'admin', active: false }]), ['b']);
  equal(admins([{ id: 'a', name: 'A', active: false }, { id: 'b', name: 'B', role: 'member' }]), ['b']);
  equal(admins([]), []);
});

test('withChanges crea, sustituye, borra y respeta la posición sin tocar el estado recibido', () => {
  const state = Model.clean(V1);
  const copy = JSON.stringify(state);
  const p = (id) => ({ id, name: id, color: 'gris' });
  const next = Model.withChanges(state, [
    { type: 'del', collection: 'projects', id: 'p1' },
    { type: 'put', collection: 'projects', record: p('nuevo') },
    { type: 'put', collection: 'projects', record: p('primero'), at: 0 },
    { type: 'put', collection: 'projects', record: { ...p('p2'), name: 'Curro' } },
    { type: 'del', collection: 'projects', id: 'no existe' },
  ]);
  equal(next.projects.map((x) => x.name), ['primero', 'Curro', 'nuevo']);
  ok(next.tasks === state.tasks, 'las colecciones que no cambian son las mismas');
  equal(JSON.stringify(state), copy);
});
