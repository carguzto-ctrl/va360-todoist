'use strict';
suite('Session');

test('entra, se recuerda al recargar y sale', async () => {
  const app = await newTeam(null);
  equal(app.session.user, null);
  app.session.signIn('eva');
  equal(app.session.user.name, 'Eva');
  const again = await app.reopen();
  equal(again.session.user.id, 'eva');
  again.session.signOut();
  equal(again.session.user, null);
  equal((await app.reopen()).session.user, null);
});

test('solo entran usuarios activos', async () => {
  const { session } = await newTeam(null);
  throws(() => session.signIn('rita'), /no puede entrar/);
  throws(() => session.signIn('nadie'), /no puede entrar/);
  throws(() => session.signIn(null), /no puede entrar/);
  equal(session.user, null);
});

test('el usuario siempre es el del estado, nunca una copia vieja', async () => {
  const { session, store } = await newTeam('ana');
  ok(session.user === store.user('ana'));
  store.updateUser('ana', { name: 'Ana María' });
  equal(session.user.name, 'Ana María');
});

test('avisa al entrar y salir, también a través de Store; y se puede dejar de escuchar', async () => {
  const { session, store } = await newTeam(null);
  const calls = [];
  const stopSession = session.subscribe(() => calls.push('session'));
  const stopStore = store.subscribe(() => calls.push('store'));
  session.signIn('eva');
  equal([...calls].sort(), ['session', 'store']);
  session.signIn('eva');
  equal(calls.length, 2, 'volver a entrar con el mismo no avisa');
  stopSession();
  stopStore();
  session.signOut();
  equal(calls.length, 2);
});

test('al dar de baja a quien tiene la sesión, se cierra y no vuelve sola al reactivarlo', async () => {
  const { session, store } = await newTeam('ana');
  store.updateUser('luis', { role: 'admin' });
  const { undo } = store.updateUser('ana', { active: false });
  equal(session.user, null);
  equal(store.visible.tasks, []);
  undo();
  ok(store.user('ana').active);
  equal(session.user, null);
});

test('al cambiar el rol de quien tiene la sesión, cambian sus permisos', async () => {
  const { session, store } = await newTeam('ana');
  store.updateUser('luis', { role: 'admin' });
  store.updateUser('ana', { role: 'guest' });
  equal(session.user.role, 'guest');
  equal(store.can('user.manage'), false);
});

test('una sesión guardada de alguien de baja o que ya no existe no vale', async () => {
  for (const signedIn of ['rita', 'nadie']) {
    const app = await newTeam(signedIn);
    equal(app.session.user, null);
    equal(app.stored('sesion'), null);
  }
});

test('con datos ilegibles la sesión no se olvida', async () => {
  const app = await newApp({ saved: '{roto', signedIn: 'ana' });
  equal(app.session.user, null);
  equal(app.stored('sesion'), 'ana');
});

test('sigue a otra pestaña que entra o sale', async () => {
  const app = await newTeam('ana');
  let calls = 0;
  app.store.subscribe(() => { calls++; });
  await app.fromOtherTab('sesion', 'eva');
  equal(app.session.user.id, 'eva');
  await app.fromOtherTab('sesion', null);
  equal(app.session.user, null);
  equal(calls, 2);
});

test('si otra pestaña da de baja a este usuario y entra con otro, no le cierra la sesión', async () => {
  const app = await newTeam('eva');
  const data = teamData();
  data.users.find((u) => u.id === 'eva').active = false;
  localStorage.setItem(`${app.prefix}:sesion`, 'ana'); // su aviso aún no ha llegado
  await app.fromOtherTab('v2', data);
  equal(app.session.user, null);
  equal(app.stored('sesion'), 'ana');
});
