'use strict';
suite('Store');
// Sin usuarios: lo que hace la aplicación cuando la usa una sola persona. El equipo, en team.test.js.

test('crear una tarea', async () => {
  const { store } = await newApp();
  const before = Date.now();
  const t = store.addTask({ title: ' Pagar ', due: '2026-03-01', star: true, id: 'mío', inventado: 1 });
  ok(t === store.task(t.id), 'devuelve el registro del estado');
  ok(t.id !== 'mío' && t.created >= before);
  equal({ ...t, id: '', created: 0 }, {
    id: '', title: 'Pagar', notes: '', projectId: null, color: null, due: '2026-03-01', star: true, done: null, created: 0,
    assigneeId: null, creatorId: null,
  });
  throws(() => store.addTask({ title: '  ' }), /necesita un título/);
  equal(store.state.tasks.length, 1);
});

test('cambiar una tarea crea un objeto nuevo y deja igual los demás', async () => {
  const { store } = await newApp();
  const [a, b] = [store.addTask({ title: 'A' }), store.addTask({ title: 'B' })];
  const before = store.state;
  store.updateTask(a.id, { title: 'A2', done: 5 });
  equal([store.task(a.id).title, store.task(a.id).done, a.title], ['A2', 5, 'A']);
  ok(store.task(a.id) !== a && store.task(b.id) === b);
  ok(store.state.projects === before.projects && store.state !== before);
  equal(before.tasks, [a, b], 'el estado anterior sigue como estaba');
});

test('lo que se fija al crear no se cambia, y un cambio que no cambia nada no avisa', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'A' });
  let calls = 0;
  store.subscribe(() => { calls++; });
  store.updateTask(t.id, { id: 'x', created: 1, creatorId: 'x', title: 'A' });
  ok(store.task(t.id) === t);
  equal(calls, 0);
  throws(() => store.updateTask(t.id, { title: '' }), /necesita un título/);
});

test('operar sobre lo que ya no existe no hace nada', async () => {
  const { store } = await newApp();
  const before = store.state;
  for (const update of ['updateTask', 'updateProject', 'updateUser', 'updateSubtask', 'updateComment']) {
    const { undo, unassigned } = store[update]('no existe', { title: 'x' });
    equal(unassigned, []);
    undo();
  }
  for (const remove of ['removeTask', 'removeProject', 'removeSubtask', 'removeComment', 'removeAttachment']) store[remove]('no existe')();
  store.setProjectMembers('no existe', []).undo();
  ok(store.state === before);
  throws(() => store.addSubtask('no existe', { title: 'x' }), /ya no existe/);
  throws(() => store.addComment('no existe', 'x'), /ya no existe/);
  equal(store.task('no existe'), undefined);
});

test('deshacer un cambio respeta lo que se tocó después', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'A', due: '2026-03-01' });
  const { undo } = store.updateTask(t.id, { title: 'B', due: '2026-04-01' });
  store.updateTask(t.id, { due: '2026-05-01', star: true });
  undo();
  const now = store.task(t.id);
  equal([now.title, now.due, now.star], ['A', '2026-05-01', true]);
  undo();
  equal(store.task(t.id).title, 'A');
  store.removeTask(t.id);
  undo();
  equal(store.state.tasks, [], 'no resucita lo borrado');
});

test('borrar una tarea borra lo suyo, y deshacer lo recupera todo en su sitio', async () => {
  const { store } = await newApp({ saved: { ...teamData(), users: [] } });
  const before = store.state;
  const undo = store.removeTask('pintar');
  equal(ids(store.state.tasks), ['limpiar', 'portada', 'suelta', 'antigua']);
  equal([ids(store.state.subtasks), ids(store.state.comments), ids(store.state.attachments)], [['s3'], ['c3'], []]);
  undo();
  equal(store.state, before);
  undo();
  equal(store.state, before, 'deshacer dos veces no duplica');
});

test('deshacer el borrado de una tarea cuyo proyecto ya no existe la deja sin proyecto', async () => {
  const { store } = await newApp();
  const p = store.addProject({ name: 'Casa' });
  const t = store.addTask({ title: 'A', projectId: p.id });
  const undo = store.removeTask(t.id);
  store.removeProject(p.id);
  undo();
  equal(store.task(t.id).projectId, null);
});

test('crear y cambiar proyectos', async () => {
  const { store } = await newApp();
  const p = store.addProject({ name: 'Casa' });
  equal(p, { id: p.id, name: 'Casa', color: 'azul', icon: null, ownerId: null });
  const q = store.addProject({ name: 'Web', color: 'rosa', icon: 'globe' });
  equal([q.color, q.icon], ['rosa', 'globe']);
  equal(store.freeColor(), 'verde');
  const { undo } = store.updateProject(p.id, { name: 'Hogar', icon: 'home' });
  equal([store.project(p.id).name, store.project(p.id).icon], ['Hogar', 'home']);
  undo();
  equal(store.project(p.id), p);
  throws(() => store.addProject({ name: '' }), /necesita un nombre/);
});

test('borrar un proyecto conserva sus tareas, y deshacer lo devuelve a su sitio con ellas', async () => {
  const { store } = await newApp();
  const [a, b, c] = ['A', 'B', 'C'].map((name) => store.addProject({ name }));
  const [t1, t2, t3] = [b, b, a].map((p) => store.addTask({ title: 'x', projectId: p.id }));
  const undo = store.removeProject(b.id);
  equal(ids(store.state.projects), ids([a, c]));
  equal([t1, t2, t3].map((t) => store.task(t.id).projectId), [null, null, a.id]);
  store.updateTask(t2.id, { projectId: c.id }); // entre tanto se movió a otro
  undo();
  equal(ids(store.state.projects), ids([a, b, c]));
  equal([t1, t2, t3].map((t) => store.task(t.id).projectId), [b.id, c.id, a.id]);
});

test('subtareas', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'A' });
  const s = store.addSubtask(t.id, { title: ' Uno ' });
  equal({ ...s, created: 0 }, { id: s.id, taskId: t.id, title: 'Uno', done: null, created: 0 });
  store.updateSubtask(s.id, { done: 7, taskId: 'otra' });
  equal([store.subtasksOf(t.id)[0].done, store.subtasksOf(t.id)[0].taskId], [7, t.id]);
  const undo = store.removeSubtask(s.id);
  equal(store.subtasksOf(t.id), []);
  undo();
  equal(store.subtasksOf(t.id)[0].title, 'Uno');
  store.removeSubtask(s.id);
  store.removeTask(t.id);
  undo();
  equal(store.state.subtasks, [], 'no deja una subtarea sin su tarea');
  throws(() => store.addSubtask(store.addTask({ title: 'B' }).id, { title: '' }), /necesita un título/);
});

test('comentarios', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'A' });
  const c = store.addComment(t.id, ' Hola ');
  equal([c.text, c.authorId, c.edited], ['Hola', null, null]);
  store.updateComment(c.id, 'Hola ');
  equal(store.commentsOf(t.id)[0].edited, null, 'sin cambios no cuenta como editado');
  store.updateComment(c.id, 'Adiós');
  equal(store.commentsOf(t.id)[0].text, 'Adiós');
  ok(store.commentsOf(t.id)[0].edited > 0);
  const undo = store.removeComment(c.id);
  equal(store.commentsOf(t.id), []);
  undo();
  equal(store.commentsOf(t.id).length, 1);
  throws(() => store.addComment(t.id, '  '), /vacío/);
  throws(() => store.updateComment(c.id, ''), /vacío/);
});

test('lo que cuelga de una tarea sale por orden de creación', async () => {
  const saved = teamData();
  saved.users = [];
  saved.subtasks = [3, 1, 2].map((n) => ({ id: `s${n}`, taskId: 'pintar', title: 'x', done: null, created: n }));
  const { store } = await newApp({ saved });
  equal(ids(store.subtasksOf('pintar')), ['s1', 's2', 's3']);
});

test('las listas de cada tarea solo cambian si cambian ellas', async () => {
  const { store } = await newApp({ saved: { ...teamData(), users: [] } });
  const { subtasksOf, commentsOf } = store;
  const [pintar, portada, comments] = [subtasksOf('pintar'), subtasksOf('portada'), commentsOf('pintar')];
  ok(subtasksOf('antigua') === subtasksOf('limpiar') && commentsOf('antigua') === subtasksOf('antigua'), 'la vacía es siempre la misma');
  store.updateTask('pintar', { title: 'x' });
  ok(subtasksOf('pintar') === pintar && commentsOf('pintar') === comments);
  store.addSubtask('pintar', { title: 'Otra' });
  ok(subtasksOf('pintar') !== pintar);
  ok(subtasksOf('portada') === portada, 'la de otra tarea no cambia');
});

test('sin usuarios, visible es el estado', async () => {
  const { store } = await newApp();
  ok(store.visible === store.state);
  store.addTask({ title: 'A' });
  ok(store.visible === store.state);
});

test('subscribe avisa de cada cambio y se puede dejar de escuchar', async () => {
  const { store } = await newApp();
  let calls = 0;
  const stop = store.subscribe(() => { calls++; });
  store.addTask({ title: 'A' });
  equal(calls, 1);
  stop();
  store.addTask({ title: 'B' });
  equal(calls, 1);
});

/* ---------- Copias ---------- */

const copy = (data) => JSON.parse(JSON.stringify(data));

test('importar combina, gana la copia, y deshacer solo quita lo importado', async () => {
  const { store } = await newApp({ saved: { ...teamData(), users: [] } });
  const before = store.state;
  const raw = { projects: [], tasks: [{ id: 'pintar', title: 'Pintar (copia)', created: 1 }, { id: 'nueva', title: 'Nueva', created: 2 }] };
  const { count, undo } = store.importData(raw);
  equal(count, 2);
  equal(ids(store.state.tasks), [...ids(before.tasks), 'nueva']);
  equal(store.task('pintar').title, 'Pintar (copia)');
  store.addSubtask('nueva', { title: 'De una tarea importada' });
  const mine = store.addTask({ title: 'Mía' });
  undo();
  equal(store.state, { ...before, tasks: [...before.tasks, mine] });
});

test('una copia de la primera versión no borra lo que ella no conocía', async () => {
  const { store } = await newTeam('ana');
  const old = {
    projects: [{ id: 'casa', name: 'Casa vieja', color: 'rojo' }],
    tasks: [{ id: 'pintar', title: 'Pintar', notes: 'x', projectId: 'casa', color: null, due: null, star: false, done: null, created: 1 }],
  };
  equal(store.importData(old).count, 1);
  equal(store.project('casa'), { id: 'casa', name: 'Casa vieja', color: 'rojo', icon: 'home', ownerId: 'luis' });
  equal([store.task('pintar').notes, store.task('pintar').assigneeId], ['x', 'eva']);
  equal(store.state.users.length, 6);
});

test('exportar e importar en otro navegador lo deja todo igual', async () => {
  const { store } = await newTeam('ana');
  const other = await newApp();
  other.store.importData(copy(store.exportData()));
  equal(other.store.state, store.state);
  equal(other.store.visible.tasks, [], 'y hay que entrar');
});

test('importar algo que no es una copia es un error y no cambia nada', async () => {
  const { store } = await newApp({ saved: { ...teamData(), users: [] } });
  const before = store.state;
  for (const bad of [null, {}, [], { tasks: [] }]) throws(() => store.importData(bad), /Formato no reconocido/);
  ok(store.state === before);
});

test('una copia no puede dejar asignadas tareas a quien no puede tenerlas', async () => {
  const { store } = await newTeam('ana');
  const raw = copy(store.exportData());
  raw.tasks.find((t) => t.id === 'portada').assigneeId = 'olga';
  store.importData(raw);
  equal(store.task('portada').assigneeId, null);
});
