'use strict';
suite('Files');

// Estas pruebas usan IndexedDB de verdad. Con --virtual-time-budget no avanzan.
async function emptyFiles() {
  for (const id of await Files.keys()) await Files.remove(id);
  return Files;
}
const aFile = (text = 'hola', name = 'nota.txt', type = 'text/plain') => new File([text], name, { type });

// Archivo que dice medir lo que se quiera, sin ocupar memoria.
function fileOfSize(size) {
  const file = aFile('x', 'enorme.zip');
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

test('guarda, lee, lista y borra', async () => {
  const files = await emptyFiles();
  await files.put('uno', new Blob(['hola'], { type: 'text/plain' }));
  await files.put('dos', new Blob(['adiós']));
  equal(await files.keys(), ['dos', 'uno']);
  const blob = await files.get('uno');
  equal([await blob.text(), blob.type], ['hola', 'text/plain']);
  equal(await files.get('tres'), null);
  await files.remove('uno');
  await files.remove('tres');
  equal(await files.keys(), ['dos']);
});

test('los errores son mensajes para el usuario', async () => {
  const files = await emptyFiles();
  await rejects(files.put('x', () => {}), /No se pudo guardar el archivo/);
  await files.put('x', new Blob(['sigue funcionando']));
  equal(await files.keys(), ['x']);
});

test('un adjunto se añade, se lee, se recupera al recargar y se quita', async () => {
  const app = await newApp({ saved: teamData(), signedIn: 'eva', files: await emptyFiles() });
  const a = await app.store.addAttachment('pintar', aFile('¡hola!'));
  ok(a.created > 0);
  equal({ ...a, created: 0 }, { id: a.id, taskId: 'pintar', authorId: 'eva', name: 'nota.txt', type: 'text/plain', size: 7, created: 0 });
  equal(ids(app.store.attachmentsOf('pintar')), ['a1', a.id]);

  const { store } = await app.reopen();
  equal(await (await store.attachmentBlob(a.id)).text(), '¡hola!');
  const undo = store.removeAttachment(a.id);
  equal(ids(store.attachmentsOf('pintar')), ['a1']);
  equal(await store.attachmentBlob(a.id), null);
  undo();
  equal(await (await store.attachmentBlob(a.id)).text(), '¡hola!', 'deshacer recupera el archivo');
});

test('un adjunto sin archivo en este navegador da null', async () => {
  const app = await newApp({ saved: teamData(), signedIn: 'eva', files: await emptyFiles() });
  equal(await app.store.attachmentBlob('a1'), null);
});

test('el límite son 25 MB', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'Con adjuntos' });
  await rejects(store.addAttachment(t.id, fileOfSize(store.MAX_FILE_SIZE + 1)), /«enorme\.zip» pesa demasiado: el máximo son 25 MB/);
  await store.addAttachment(t.id, fileOfSize(store.MAX_FILE_SIZE));
  equal(store.attachmentsOf(t.id).length, 1);
});

test('si el archivo no se puede guardar no queda adjunto', async () => {
  const files = { ...memoryFiles(), put: async () => { throw new Error('No queda espacio'); } };
  const { store } = await newApp({ files });
  const t = store.addTask({ title: 'Con adjuntos' });
  await rejects(store.addAttachment(t.id, aFile()), /No queda espacio/);
  equal(store.attachmentsOf(t.id), []);
});

test('si la tarea se borra mientras se guarda el archivo, no queda adjunto', async () => {
  const { store } = await newApp();
  const t = store.addTask({ title: 'Con adjuntos' });
  const adding = store.addAttachment(t.id, aFile());
  store.removeTask(t.id);
  await rejects(adding, /ya no existe/);
  equal(store.state.attachments, []);
});

test('quien no puede editar la tarea no adjunta ni quita; y solo lee quien la ve', async () => {
  const { store, session } = await newTeam('ivan');
  await rejects(store.addAttachment('pintar', aFile()), /No tienes permiso/);
  throws(() => store.removeAttachment('a1'), /No tienes permiso/);
  equal(await store.attachmentBlob('a1'), null);
  session.signIn('olga');
  await rejects(store.attachmentBlob('a1'), /No tienes permiso/);
});

test('al arrancar se borran los archivos sin adjunto, y solo esos', async () => {
  const app = await newApp({ files: await emptyFiles() });
  const t = app.store.addTask({ title: 'Con adjuntos' });
  const [kept, removed] = [await app.store.addAttachment(t.id, aFile()), await app.store.addAttachment(t.id, aFile())];
  app.store.removeAttachment(removed.id);
  equal((await app.files.keys()).length, 2, 'no se borra en el momento');
  await app.reopen();
  await until(async () => (await app.files.keys()).length === 1);
  equal(await app.files.keys(), [kept.id]);
});

test('tras un error de lectura no se borra ningún archivo, ni entonces ni después', async () => {
  const app = await newApp({ saved: '{roto' });
  await app.files.put('a1', aFile());
  const again = await app.reopen();
  again.store.addTask({ title: 'Sigo trabajando' }); // sobrescribe los datos dañados, pero queda su copia
  await app.reopen();
  await tick(50);
  equal(await app.files.keys(), ['a1']);
});

test('no borra un archivo cuyo adjunto llega desde otra pestaña mientras tanto', async () => {
  const app = await newApp({ saved: teamData() });
  await app.files.put('nuevo', aFile());
  const files = {
    ...app.files,
    keys: async () => {
      const data = teamData();
      data.attachments.push({ ...data.attachments[0], id: 'nuevo' });
      setTimeout(() => app.fromOtherTab('v2', data), 5); // entre que se lista y se borra
      return app.files.keys();
    },
  };
  const session = createSession(app.prefix);
  const store = createStore({ repository: createRepository(app.prefix), session, files, cleanDelay: 50 });
  await store.ready;
  await tick(150);
  equal(await app.files.keys(), ['nuevo']);
});

test('al terminar no quedan archivos de prueba', async () => {
  await emptyFiles();
  equal(await Files.keys(), []);
});
