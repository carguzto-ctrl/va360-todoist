'use strict';
// Utilidades comunes: una aplicación aislada para cada prueba y unos datos de ejemplo.

// Archivos en memoria, para las pruebas a las que no les importa IndexedDB.
function memoryFiles() {
  const blobs = new Map();
  return {
    put: async (id, blob) => { blobs.set(id, blob); },
    get: async (id) => blobs.get(id) ?? null,
    remove: async (id) => { blobs.delete(id); },
    keys: async () => [...blobs.keys()],
  };
}

// Aplicación (sin interfaz) ya arrancada, con su propio almacenamiento. Opciones:
//   saved     datos guardados en aldia:v2 (objeto, o texto para simular datos dañados)
//   old       lo mismo en aldia:v1
//   signedIn  id del usuario que tenía la sesión abierta
//   files     dónde van los archivos (por defecto, en memoria)
// reopen() la vuelve a arrancar con lo que haya guardado, como al recargar la página.
let appCount = 0;
async function newApp({ saved, old, signedIn, files = memoryFiles() } = {}) {
  const prefix = `${Model.PREFIX}-${++appCount}`;
  const asText = (value) => (typeof value === 'string' ? value : JSON.stringify(value));
  const write = (key, value) => localStorage.setItem(`${prefix}:${key}`, asText(value));
  if (old) write('v1', old);
  if (saved) write('v2', saved);
  if (signedIn) write('sesion', signedIn);

  async function open() {
    const repository = createRepository(prefix);
    const session = createSession(prefix);
    const store = createStore({ repository, session, files, cleanDelay: 0 });
    await store.ready;
    return {
      prefix, repository, session, store, files, reopen: open,
      stored: (key = 'v2') => localStorage.getItem(`${prefix}:${key}`),
      // Simula que otra pestaña guardó algo (null: lo borró).
      fromOtherTab(key, value) {
        if (value === null) localStorage.removeItem(`${prefix}:${key}`);
        else write(key, value);
        window.dispatchEvent(new StorageEvent('storage', { key: `${prefix}:${key}` }));
        return tick();
      },
    };
  }
  return open();
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(condition) {
  while (!(await condition())) await tick(10);
}

const ids = (list) => list.map((x) => x.id);

// Un equipo en el que caben todos los casos:
//   ana (Admin) · luis (Miembro, dueño de «Casa») · eva (Miembro con acceso a «Casa»)
//   ivan (Invitado con acceso a «Casa») · olga (Miembro sin proyectos) · rita (Miembro de baja)
function teamData() {
  const person = (id, name, role, active = true) => ({ id, name, color: 'azul', role, active, created: 1 });
  const aTask = (id, title, data) => ({
    id, title, notes: '', projectId: null, color: null, due: null, star: false, done: null, created: 1,
    assigneeId: null, creatorId: null, ...data,
  });
  return {
    users: [
      person('ana', 'Ana', 'admin'), person('luis', 'Luis', 'member'), person('eva', 'Eva', 'member'),
      person('ivan', 'Iván', 'guest'), person('olga', 'Olga', 'member'), person('rita', 'Rita', 'member', false),
    ],
    projects: [
      { id: 'casa', name: 'Casa', color: 'verde', icon: 'home', ownerId: 'luis' },
      { id: 'web', name: 'Web', color: 'azul', icon: null, ownerId: 'ana' },
      { id: 'otro', name: 'Otro', color: 'rosa', icon: null, ownerId: null },
    ],
    memberships: [
      { id: 'casa:eva', projectId: 'casa', userId: 'eva' },
      { id: 'casa:ivan', projectId: 'casa', userId: 'ivan' },
      { id: 'casa:rita', projectId: 'casa', userId: 'rita' },
    ],
    tasks: [
      aTask('pintar', 'Pintar', { projectId: 'casa', assigneeId: 'eva', creatorId: 'luis' }),
      aTask('limpiar', 'Limpiar', { projectId: 'casa' }),
      aTask('portada', 'Portada', { projectId: 'web', assigneeId: 'ana', creatorId: 'ana' }),
      aTask('suelta', 'Suelta', { creatorId: 'luis', assigneeId: 'olga' }),
      aTask('antigua', 'Antigua'),
    ],
    subtasks: [
      { id: 's1', taskId: 'pintar', title: 'Comprar pintura', done: null, created: 1 },
      { id: 's2', taskId: 'pintar', title: 'Tapar muebles', done: 5, created: 2 },
      { id: 's3', taskId: 'portada', title: 'Boceto', done: null, created: 3 },
    ],
    comments: [
      { id: 'c1', taskId: 'pintar', authorId: 'ivan', text: 'De azul', created: 1, edited: null },
      { id: 'c2', taskId: 'pintar', authorId: 'eva', text: 'Mejor verde', created: 2, edited: null },
      { id: 'c3', taskId: 'portada', authorId: 'ana', text: 'Con foto', created: 3, edited: null },
    ],
    attachments: [
      { id: 'a1', taskId: 'pintar', authorId: 'luis', name: 'pared.png', type: 'image/png', size: 4, created: 1 },
    ],
  };
}

// La aplicación con ese equipo y la sesión de alguien abierta (null: de nadie).
const newTeam = (signedIn = 'ana') => newApp({ saved: teamData(), signedIn });
