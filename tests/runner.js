'use strict';
// Corredor de pruebas mínimo. Cada archivo de pruebas usa:
//   suite('Tema')                              a qué pertenecen las pruebas que siguen
//   test('qué comprueba', async () => { … })   falla si lanza un error o tarda más de 10 s
//   ok(valor, mensaje) · equal(real, esperado, mensaje) · throws(fn, /mensaje/) · rejects(promesa, /mensaje/)
// Se ejecutan de una en una, en orden, cuando la página termina de cargar.
const { suite, test, ok, equal, throws, rejects } = (() => {
  const TIMEOUT = 10000;
  const tests = [];
  let topic = '';

  /* ---------- Comprobaciones ---------- */

  const show = (v) => (v === undefined ? 'undefined' : JSON.stringify(v));

  // Sin importar el orden de los campos.
  function same(a, b) {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  function ok(value, message = 'se esperaba algo verdadero') {
    if (!value) throw new Error(message);
  }

  function equal(actual, expected, message = '') {
    if (same(actual, expected)) return;
    throw new Error(`${message ? `${message}: ` : ''}se esperaba ${show(expected)} y es ${show(actual)}`);
  }

  function expectError(error, pattern) {
    if (!error) throw new Error(`se esperaba un error como ${pattern}`);
    if (!pattern.test(error.message)) throw new Error(`se esperaba un error como ${pattern} y es «${error.message}»`);
  }

  function throws(fn, pattern = /./) {
    let error = null;
    try {
      fn();
    } catch (err) {
      error = err;
    }
    expectError(error, pattern);
  }

  async function rejects(promise, pattern = /./) {
    expectError(await promise.then(() => null, (err) => err), pattern);
  }

  /* ---------- Ejecución ---------- */

  function suite(name) {
    topic = name;
  }
  function test(name, fn) {
    tests.push({ name: `${topic}: ${name}`, fn });
  }

  function limited(promise) {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no terminó en ${TIMEOUT / 1000} s`)), TIMEOUT);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  function clearStorage() {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(Model.PREFIX)) localStorage.removeItem(key);
    }
  }

  async function run() {
    const out = document.querySelector('#resultado');
    const print = (line, failed) => {
      const node = document.createElement('span');
      node.textContent = `${line}\n`;
      if (failed) node.className = 'fail';
      out.append(node);
    };
    if (!Model.PREFIX.startsWith('aldia-pruebas')) {
      print('FALLO: sin un prefijo propio, las pruebas borrarían los datos reales', true);
      return;
    }

    // ?solo=texto: solo las pruebas cuyo nombre lo contiene, como «?solo=Store: crear».
    const only = new URLSearchParams(location.search).get('solo');
    const chosen = only ? tests.filter((t) => t.name.toLowerCase().includes(only.toLowerCase())) : tests;

    let failures = 0;
    clearStorage();
    for (const { name, fn } of chosen) {
      try {
        await limited(Promise.resolve().then(fn));
        print(`OK ${name}`);
      } catch (err) {
        failures++;
        print(`FALLO ${name} — ${err.message}`, true);
      }
    }
    clearStorage();
    const summary = `${chosen.length} pruebas, ${failures} fallos`;
    print(summary, failures > 0);
    document.title = `${failures ? '✗' : '✓'} ${summary}`;
  }

  window.addEventListener('load', run);
  return { suite, test, ok, equal, throws, rejects };
})();
