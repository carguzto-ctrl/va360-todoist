'use strict';
suite('Core');

// 2026-12-11 es viernes.
const PEOPLE = [
  { id: 'ana', name: 'Ana' }, { id: 'anam', name: 'Ana María' }, { id: 'luis', name: 'Luis' },
  { id: 'luc1', name: 'Lucía' }, { id: 'luc2', name: 'Lucía' }, { id: 'ivan', name: 'Iván Núñez' }, { id: 'dom', name: 'Domingo' },
];
const read = (text, options) => Core.parse(text, {
  today: '2026-12-11', projects: [{ id: 'casa', name: 'Casa' }], users: PEOPLE, me: 'ana', ...options,
});

test('@nombre asigna la tarea y sale del título', () => {
  equal(read('Pagar la luz @Luis'), { title: 'Pagar la luz', assigneeId: 'luis' });
  equal(read('@Luis pagar la luz'), { title: 'pagar la luz', assigneeId: 'luis' });
  equal(read('Pagar @Luis, sin falta'), { title: 'Pagar, sin falta', assigneeId: 'luis' });
});

test('@nombre convive con la fecha, el proyecto y la importancia', () => {
  equal(read('Pagar la luz mañana @luis #casa !'), {
    title: 'Pagar la luz', due: '2026-12-12', project: { id: 'casa' }, assigneeId: 'luis', star: true,
  });
});

test('@nombre no distingue tildes ni mayúsculas y admite el nombre sin espacios', () => {
  equal(read('Pintar @IVANNUNEZ').assigneeId, 'ivan');
  equal(read('Pintar @Ana_María').assigneeId, 'anam');
  equal(read('Pintar @Iva\u0301n').assigneeId, 'ivan', 'con la tilde aparte');
});

test('@nombre vale por su comienzo si solo hay una persona posible', () => {
  equal(read('Pintar @iv').assigneeId, 'ivan');
  equal(read('Pintar @ana').assigneeId, 'ana', 'la coincidencia exacta manda');
  for (const text of ['Pintar @lu', 'Pintar @i', 'Pintar @Lucía', 'Pintar @pepe']) {
    equal(read(text), { title: text }, 'varias o ninguna: se queda como texto');
  }
});

test('@yo es quien escribe, salvo que alguien se llame así', () => {
  equal(read('Pintar @yo').assigneeId, 'ana');
  equal(read('Pintar @Yo', { users: [...PEOPLE, { id: 'yola', name: 'Yolanda' }] }).assigneeId, 'ana');
  equal(read('Pintar @yo', { users: [...PEOPLE, { id: 'yo', name: 'Yo' }] }).assigneeId, 'yo');
  equal(read('Pintar @yo', { me: null }), { title: 'Pintar @yo' });
});

test('un correo o una dirección no es una persona', () => {
  for (const text of ['Escribir a luis@casa.com', 'Escribir a @luis.com', 'Escribir a @luis@casa.com', 'Escribir a @luis/fotos']) {
    equal(read(text), { title: text });
  }
  equal(read('Escribir a @luis.').assigneeId, 'luis');
});

test('un nombre que parece una fecha es un nombre', () => {
  equal(read('Pintar @domingo'), { title: 'Pintar', assigneeId: 'dom' });
  equal(read('Escribir a @lunes'), { title: 'Escribir a @lunes' });
  const users = [...PEOPLE, { id: 'jd', name: 'José Domingo' }];
  equal(read('Pintar @Jose_Domingo la pared', { users }), { title: 'Pintar la pared', assigneeId: 'jd' });
  equal(read('Pintar @Jose-Domingo', { users }), { title: 'Pintar', assigneeId: 'jd' });
  equal(read('Obra #Obra_lunes'), { title: 'Obra', project: { name: 'Obra lunes' } }, 'ni en un #proyecto');
});

test('con varios @ vale el último que sea de alguien', () => {
  equal(read('Pintar @ana @luis @pepe'), { title: 'Pintar @ana @pepe', assigneeId: 'luis' });
});

test('@nombre a secas es un título; elegido a mano o sin usuarios, es texto', () => {
  equal(read('@luis'), { title: '@luis' });
  equal(read('Pintar @luis', { skip: { assignee: true } }), { title: 'Pintar @luis' });
  equal(read('Pintar @luis', { users: undefined, me: null }), { title: 'Pintar @luis' });
});

/* ---------- Filtros ---------- */

function found(ui) {
  const { tasks, projects } = teamData();
  const done = { ...tasks[0], id: 'hecha', done: 5 };
  const dated = { ...tasks[0], id: 'fechada', due: '2026-12-11', color: 'rojo' };
  const byId = new Map(projects.map((p) => [p.id, p]));
  return ids(Core.filterTasks([...tasks, done, dated], ui, byId, '2026-12-11'));
}

test('«Asignadas a mí» enseña mis tareas pendientes', () => {
  equal(found({ view: 'mine', me: 'eva' }), ['pintar', 'fechada']);
  equal(found({ view: 'mine', me: 'olga' }), ['suelta']);
  equal(found({ view: 'mine', me: 'ivan' }), []);
});

test('«Asignadas a mí» sin nadie dentro no enseña las tareas sin asignar', () => {
  equal(found({ view: 'mine', me: null }), []);
  equal(found({ view: 'mine' }), []);
});

test('«Asignadas a mí» se combina con el día, el color y la búsqueda', () => {
  equal(found({ view: 'mine', me: 'eva', day: '2026-12-11' }), ['fechada']);
  equal(found({ view: 'mine', me: 'eva', color: 'verde' }), ['pintar']);
  equal(found({ view: 'mine', me: 'eva', q: 'PINT' }), ['pintar', 'fechada']);
  equal(found({ view: 'mine', me: 'eva', q: 'nada' }), []);
});

test('las demás vistas no dependen de quién mira', () => {
  equal(found({ view: 'casa', me: 'olga' }), ['pintar', 'limpiar', 'fechada']);
});
