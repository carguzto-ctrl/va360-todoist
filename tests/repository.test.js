'use strict';
suite('Repository');

const OLD_DATA = {
  projects: [{ id: 'p1', name: 'Casa', color: 'verde' }],
  tasks: [{ id: 't1', title: 'Pagar', notes: '', projectId: 'p1', color: null, due: null, star: false, done: null, created: 1 }],
};

// Store con un repositorio de mentira, para hacerlo fallar o ver qué recibe.
async function storeWith(fake) {
  const { session, files } = await newApp();
  const repository = { load: async () => Model.empty(), save: async () => {}, subscribe: () => {}, ...fake };
  const store = createStore({ repository, session, files });
  await store.ready;
  return store;
}

test('sin nada guardado se empieza en blanco y no se escribe nada', async () => {
  const app = await newApp();
  equal(app.store.state, Model.empty());
  equal([app.stored('v1'), app.stored('v2'), app.store.problem], [null, null, null]);
});

test('migra los datos de la primera versión y los deja intactos', async () => {
  const text = JSON.stringify(OLD_DATA, null, 1);
  const app = await newApp({ old: text });
  equal(app.store.state, Model.clean(OLD_DATA));
  equal(JSON.parse(app.stored()), Model.clean(OLD_DATA));
  app.store.addTask({ title: 'Nueva' });
  app.store.removeTask('t1');
  equal(app.stored('v1'), text);
});

test('no vuelve a migrar encima de los datos nuevos, ni vacíos ni dañados', async () => {
  const app = await newApp({ old: OLD_DATA });
  app.store.removeTask('t1');
  app.store.removeProject('p1');
  equal((await app.reopen()).store.state, Model.empty());

  const damaged = await newApp({ old: OLD_DATA, saved: '{roto' });
  equal(damaged.store.state, Model.empty());
});

test('lo guardado se recupera al recargar', async () => {
  const app = await newApp();
  const p = app.store.addProject({ name: 'Casa', icon: 'home' });
  const t = app.store.addTask({ title: 'Pintar', projectId: p.id, due: '2026-03-01' });
  app.store.addSubtask(t.id, { title: 'Comprar' });
  app.store.addComment(t.id, 'De azul');
  equal((await app.reopen()).store.state, app.store.state);
});

test('guarda antes de que la operación termine, para no perder nada al cerrar la página', async () => {
  const app = await newApp();
  const t = app.store.addTask({ title: 'Última' });
  equal(ids(JSON.parse(app.stored()).tasks), [t.id]);
});

test('los datos dañados se apartan una sola vez y se avisa', async () => {
  for (const [key, options] of [['v2', { saved: '{roto' }], ['v1', { old: '[]' }]]) {
    const app = await newApp(options);
    equal(app.store.state, Model.empty());
    ok(app.store.problem.includes(`«${app.prefix}:${key}:danado-`), app.store.problem);
    await app.reopen();
    const backups = Object.keys(localStorage).filter((k) => k.startsWith(`${app.prefix}:${key}:danado-`));
    equal(backups.length, 1);
    equal(localStorage.getItem(backups[0]), options.saved || options.old);
  }
});

test('el aviso de datos ilegibles se quita si otra pestaña los arregla', async () => {
  const app = await newApp({ saved: '{roto' });
  ok(app.store.problem);
  await app.fromOtherTab('v2', OLD_DATA);
  equal([ids(app.store.state.tasks), app.store.problem], [['t1'], null]);
});

test('avisa si no se puede guardar y deja de avisar cuando se puede', async () => {
  let fails = true;
  const store = await storeWith({ save: async () => { if (fails) throw new Error('No se pudo guardar'); } });
  let calls = 0;
  store.subscribe(() => { calls++; });
  store.addTask({ title: 'Una' });
  await tick();
  equal(store.problem, 'No se pudo guardar');
  equal(calls, 2, 'avisa del cambio y del problema');
  equal(store.state.tasks.length, 1, 'el cambio sigue en pantalla');
  fails = false;
  store.addTask({ title: 'Dos' });
  await tick();
  equal(store.problem, null);
});

test('si no se pueden leer los datos, arranca vacía y con un aviso', async () => {
  const failing = (kept) => storeWith({
    load: async () => { throw Object.assign(new Error('Este navegador no permite guardar datos'), { kept }); },
  });
  const store = await failing(true);
  ok(/no permite guardar/.test(store.problem));
  store.addTask({ title: 'Una' });
  equal(store.state.tasks.length, 1);
  // Si el repositorio no dice que guardar encima es seguro, no se guarda.
  const blocked = await failing(undefined);
  throws(() => blocked.addTask({ title: 'Otra' }), /no permite guardar/);
});

test('antes de leer los datos no se puede cambiar nada', async () => {
  const app = await newApp({ saved: OLD_DATA });
  const store = createStore({ repository: app.repository, session: app.session, files: app.files });
  throws(() => store.addTask({ title: 'Demasiado pronto' }), /cargando/);
  await store.ready;
  equal(ids(store.state.tasks), ['t1']);
});

test('save recibe los cambios, con sus efectos en cascada, y el estado resultante', async () => {
  const calls = [];
  const store = await storeWith({
    load: async () => Model.clean(OLD_DATA),
    save: async (changes, state) => { calls.push({ changes, state }); },
  });
  store.removeProject('p1');
  equal(calls.length, 1);
  equal(calls[0].changes, [
    { type: 'del', collection: 'projects', id: 'p1' },
    { type: 'put', collection: 'tasks', record: store.state.tasks[0] },
  ]);
  ok(calls[0].state === store.state);
});

test('se entera de los cambios de otra pestaña', async () => {
  const app = await newApp({ saved: OLD_DATA });
  let calls = 0;
  app.store.subscribe(() => { calls++; });
  await app.fromOtherTab('v2', { ...OLD_DATA, tasks: [...OLD_DATA.tasks, { id: 't2', title: 'De otra pestaña', created: 2 }] });
  equal(ids(app.store.state.tasks), ['t1', 't2']);
  equal(calls, 1);
  await app.fromOtherTab('ui', '{}');
  equal(calls, 1, 'lo que no son datos no cuenta');
});

test('si falla leer un cambio de otra pestaña, se conserva lo que hay y no se guarda encima', async () => {
  const app = await newApp({ saved: OLD_DATA });
  await app.fromOtherTab('v2', '{roto');
  equal(ids(app.store.state.tasks), ['t1'], 'sigue mostrando lo último que se leyó');
  ok(/Recarga la página/.test(app.store.problem), app.store.problem);
  throws(() => app.store.addTask({ title: 'Nueva' }), /Recarga la página/);
  equal(app.stored(), '{roto', 'no escribe encima');
  await app.fromOtherTab('v2', OLD_DATA);
  equal(app.store.problem, null);
  app.store.addTask({ title: 'Ya se puede' });
  equal(JSON.parse(app.stored()).tasks.length, 2);
});

test('si no se pueden apartar unos datos ilegibles, no se guarda nada encima', async () => {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key.includes(':danado-')) throw new Error('Sin espacio');
    return setItem.call(this, key, value);
  };
  let app;
  try {
    app = await newApp({ saved: '{roto' });
  } finally {
    Storage.prototype.setItem = setItem;
  }
  throws(() => app.store.addTask({ title: 'Nueva' }), /No se guardará nada/);
  equal(app.stored(), '{roto');
});
