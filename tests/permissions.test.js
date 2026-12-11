'use strict';
suite('Permissions');

const EVERYONE = ['ana', 'luis', 'eva', 'ivan', 'olga', 'rita'];
const personIn = (state, id) => state.users.find((u) => u.id === id) || null;
const of = (collection, id) => (state) => state[collection].find((x) => x.id === id);
const nothing = () => undefined;

// Cada fila: acción, sobre qué, y quiénes pueden (de teamData; rita está de baja y nunca puede nada).
const TABLE = [
  ['task.view', of('tasks', 'pintar'), 'ana luis eva ivan'],
  ['task.view', of('tasks', 'portada'), 'ana'],
  ['task.view', of('tasks', 'suelta'), 'ana luis olga'],
  ['task.view', of('tasks', 'antigua'), 'ana'],
  ['task.view', nothing, ''],
  ...['task.edit', 'task.assign', 'task.delete'].flatMap((action) => [
    [action, of('tasks', 'pintar'), 'ana luis eva'],
    [action, of('tasks', 'portada'), 'ana'],
    [action, of('tasks', 'suelta'), 'ana luis olga'],
    [action, of('tasks', 'antigua'), 'ana'],
    [action, nothing, ''],
  ]),
  ['task.create', () => ({ projectId: 'casa' }), 'ana luis eva'],
  ['task.create', () => ({ projectId: 'web' }), 'ana'],
  ['task.create', () => ({ projectId: 'no existe' }), ''],
  ['task.create', () => ({ projectId: null }), 'ana luis eva olga'],
  ['task.create', nothing, 'ana luis eva olga'],
  ['comment.create', of('tasks', 'pintar'), 'ana luis eva ivan'],
  ['comment.create', of('tasks', 'portada'), 'ana'],
  ['comment.edit', of('comments', 'c1'), 'ivan'],
  ['comment.edit', of('comments', 'c2'), 'eva'],
  ['comment.edit', nothing, ''],
  ['comment.delete', of('comments', 'c1'), 'ana ivan'],
  ['comment.delete', of('comments', 'c2'), 'ana eva'],
  ['comment.delete', nothing, ''],
  ['project.view', of('projects', 'casa'), 'ana luis eva ivan'],
  ['project.view', of('projects', 'web'), 'ana'],
  ['project.view', nothing, ''],
  ...['project.edit', 'project.members', 'project.delete'].flatMap((action) => [
    [action, of('projects', 'casa'), 'ana luis'],
    [action, of('projects', 'otro'), 'ana'],
    [action, nothing, ''],
  ]),
  ['project.create', nothing, 'ana luis eva olga'],
  ['user.manage', nothing, 'ana'],
  ['data.export', nothing, 'ana'],
  ['data.import', nothing, 'ana'],
];

test('la tabla cubre todas las acciones', () => {
  equal([...new Set(TABLE.map(([action]) => action))].sort(), [...Permissions.ACTIONS].sort());
});

for (const [action, subjectIn, allowed] of TABLE) {
  const about = subjectIn(teamData());
  const label = about ? about.id ?? about.projectId ?? 'sin proyecto' : 'nada';
  test(`${action} (${label}): ${allowed || 'nadie'}`, () => {
    const state = teamData();
    const can = EVERYONE.filter((id) => Permissions.can(personIn(state, id), action, subjectIn(state), state));
    equal(can.join(' '), allowed);
    equal(Permissions.can(null, action, subjectIn(state), state), false, 'sin sesión');
  });
}

test('sin usuarios creados todo está permitido y se ve todo', () => {
  const state = { ...teamData(), users: [] };
  for (const action of Permissions.ACTIONS) equal(Permissions.can(null, action, undefined, state), true, action);
  ok(Permissions.visible(null, state) === state);
});

test('una acción desconocida es un error, también sin usuarios', () => {
  throws(() => Permissions.can(null, 'task.fly', null, Model.empty()), /Acción desconocida: task\.fly/);
  throws(() => Permissions.can(null, 'toString', null, Model.empty()), /Acción desconocida/);
  throws(() => Permissions.denial('task.fly'), /Acción desconocida/);
});

test('el motivo se puede mostrar al usuario', () => {
  equal(Permissions.denial('user.manage'), 'No tienes permiso para gestionar usuarios.');
});

test('quien dejó de ver la tarea ya no edita ni borra su comentario', () => {
  const state = { ...teamData(), memberships: [] };
  for (const action of ['comment.edit', 'comment.delete']) {
    equal(Permissions.can(personIn(state, 'ivan'), action, state.comments[0], state), false, action);
  }
});

test('el dueño de un proyecto que pasa a invitado lo ve pero no lo gestiona', () => {
  const state = teamData();
  const guest = { ...personIn(state, 'luis'), role: 'guest' };
  equal(Permissions.can(guest, 'project.view', state.projects[0], state), true);
  equal(Permissions.can(guest, 'project.edit', state.projects[0], state), false);
});

test('a quién se puede asignar', () => {
  const state = teamData();
  const who = (projectId) =>
    EVERYONE.filter((id) => Permissions.assignable(personIn(state, id), projectId, state)).join(' ');
  equal(who('casa'), 'ana luis eva', 'ni el invitado ni quien está de baja');
  equal(who('web'), 'ana');
  equal(who(null), 'ana luis eva olga');
  equal(Permissions.assignable(undefined, null, state), false);
});

test('visible: cada uno lo suyo, en todas las colecciones', () => {
  const state = teamData();
  const seen = (id) => {
    const { users, ...rest } = Permissions.visible(personIn(state, id), state);
    equal(users, state.users, 'usuarios');
    return Object.fromEntries(Object.entries(rest).map(([c, list]) => [c, ids(list).join(' ')]));
  };
  const casa = {
    projects: 'casa', memberships: 'casa:eva casa:ivan casa:rita', subtasks: 's1 s2', comments: 'c1 c2', attachments: 'a1',
  };
  equal(seen('luis'), { ...casa, tasks: 'pintar limpiar suelta' });
  equal(seen('eva'), { ...casa, tasks: 'pintar limpiar' });
  equal(seen('ivan'), { ...casa, tasks: 'pintar limpiar' });
  equal(seen('olga'), { projects: '', memberships: '', tasks: 'suelta', subtasks: '', comments: '', attachments: '' });
  ok(Permissions.visible(personIn(state, 'ana'), state) === state, 'el Admin lo ve todo');
});

test('visible: sin sesión, o de baja, solo entre quiénes elegir para entrar', () => {
  const state = teamData();
  for (const user of [null, personIn(state, 'rita'), { ...personIn(state, 'ana'), active: false }]) {
    const seen = Permissions.visible(user, state);
    equal(ids(seen.users), ['ana', 'luis', 'eva', 'ivan', 'olga']);
    equal(Model.COLLECTIONS.filter((c) => seen[c].length), ['users']);
  }
});

test('visible: los registros son los mismos objetos', () => {
  const state = teamData();
  ok(Permissions.visible(personIn(state, 'eva'), state).tasks[0] === state.tasks[0]);
});
