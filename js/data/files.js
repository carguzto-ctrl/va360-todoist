'use strict';
// Archivos adjuntos (IndexedDB de este navegador). Aquí solo está el contenido, bajo el id de su adjunto;
// el nombre, el tipo y el tamaño están en la colección `attachments`.
const createFiles = (prefix) => {
  const STORE = 'archivos';
  let opening = null;

  function open() {
    if (opening) return opening;
    const attempt = new Promise((resolve, reject) => {
      const request = indexedDB.open(`${prefix}-archivos`, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const forget = () => { opening = null; };
        db.onclose = forget;
        db.onversionchange = () => { db.close(); forget(); };
        resolve(db);
      };
    });
    opening = attempt;
    attempt.catch(() => { opening = null; }); // que se pueda volver a intentar
    return attempt;
  }

  // Ejecuta una petición en su propia transacción. Los errores salen con un mensaje para el usuario.
  async function run(mode, message, makeRequest) {
    let db;
    try {
      db = await open();
    } catch (err) {
      console.error(err);
      throw new Error('Este navegador no permite guardar archivos.');
    }
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = makeRequest(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error || request.error);
      });
    } catch (err) {
      console.error(err);
      throw new Error(err?.name === 'QuotaExceededError'
        ? 'No queda espacio en este navegador para guardar el archivo.'
        : message);
    }
  }

  return {
    put: async (id, blob) => { await run('readwrite', 'No se pudo guardar el archivo.', (s) => s.put(blob, id)); },
    // null si no está.
    get: async (id) => (await run('readonly', 'No se pudo leer el archivo.', (s) => s.get(id))) ?? null,
    remove: async (id) => { await run('readwrite', 'No se pudo eliminar el archivo.', (s) => s.delete(id)); },
    keys: () => run('readonly', 'No se pudieron leer los archivos.', (s) => s.getAllKeys()),
  };
};

const Files = createFiles(Model.PREFIX);
