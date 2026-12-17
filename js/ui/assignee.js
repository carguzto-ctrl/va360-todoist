'use strict';
// A quién está asignada cada tarea: elegirlo al crearla y en su pantalla, y verlo en la lista.
// Sin sesión (no hay usuarios) nada de esto aparece. La vista «Asignadas a mí» está en sidebar.js.
(() => {
  const { el, avatar } = Dom;
  const { ui } = App;

  /* ---------- Personas ---------- */

  const personOf = (task) => (task.assigneeId && Store.user(task.assigneeId)) || null;

  function nameOf(user) {
    if (!user.active) return `${user.name} (de baja)`;
    return user.id === ui.me ? `${user.name} (yo)` : user.name;
  }

  // Yo primero y el resto por orden alfabético.
  const meFirst = (users) => [...users].sort((a, b) =>
    Number(b.id === ui.me) - Number(a.id === ui.me) || a.name.localeCompare(b.name, 'es'));

  // «Sin asignar» y las personas, en un <select>. Solo lo rehace si cambian las opciones: conserva el foco.
  function fill(select, people, value) {
    const key = JSON.stringify(people.map((u) => [u.id, nameOf(u)]));
    if (select.dataset.key !== key) {
      select.dataset.key = key;
      select.replaceChildren(el('option', { value: '' }, 'Sin asignar'),
        ...people.map((u) => el('option', { value: u.id }, nameOf(u))));
    }
    select.value = value || '';
  }

  function assign(taskId, userId) {
    const task = App.task(taskId);
    if (!task || task.assigneeId === userId) return;
    const message = !userId ? 'Tarea sin asignar'
      : userId === ui.me ? 'Tarea asignada a ti'
        : `Tarea asignada a ${Store.user(userId).name}`;
    const result = App.change(() => Store.updateTask(taskId, { assigneeId: userId }), message);
    // Una tarea sin proyecto deja de verse si ya no es de uno.
    if (result && !App.task(taskId)) App.toast(`${message}: ya no la ves`, result.undo);
  }

  /* ---------- Al crear una tarea ---------- */

  // Lo elegido aquí manda sobre el @nombre del texto; lo lleva el borrador de Composer. Si se pidió a alguien
  // que no puede tenerla, se le enseña elegido (el aviso explica que no se asignará) para poder cambiarlo.
  const select = el('select', { 'aria-label': 'Persona asignada' });
  select.addEventListener('change', () => Composer.choose({ assigneeId: select.value || null }));
  Composer.addField({
    node: select,
    value: () => ({}),
    reset() {},
    sync(draft) {
      select.hidden = !ui.me;
      if (!ui.me) return;
      const people = meFirst(Composer.assignable(draft));
      const refused = draft.refused && Store.user(draft.refused.userId);
      if (refused) people.push(refused);
      fill(select, people, draft.assigneeId || refused?.id);
    },
  });

  /* ---------- En la pantalla de la tarea ---------- */

  function mount(taskId) {
    if (!ui.me) return null;
    const face = el('span', { class: 'assignee-face' });
    const pick = el('select', { 'aria-labelledby': 'panel-assignee' });
    const take = el('button', { type: 'button', class: 'assignee-take' }, 'Asignarme');
    const node = el('div', { class: 'assignee' }, el('div', { class: 'assignee-line' }, face, pick), take);

    pick.addEventListener('change', () => {
      assign(taskId, pick.value || null);
      update(); // si no se pudo, el desplegable vuelve a decir quién la tiene
    });
    take.addEventListener('click', () => assign(taskId, ui.me));

    function update() {
      const task = App.task(taskId);
      if (!task) return;
      const person = personOf(task);
      const editable = App.can('task.assign', task);
      const people = meFirst(Store.assignableUsers(task));
      if (person && !people.some((u) => u.id === person.id)) people.push(person); // que se vea quién la tiene
      const canTake = editable && !person && people.some((u) => u.id === ui.me);

      fill(pick, people, person?.id);
      pick.disabled = !editable;
      const shownFace = face.firstChild;
      if (!person) face.replaceChildren();
      else if (!shownFace || shownFace.dataset.key !== JSON.stringify(person)) {
        const next = avatar(person, { size: 28 });
        next.dataset.key = JSON.stringify(person);
        next.setAttribute('aria-hidden', 'true'); // el nombre ya está en el desplegable
        face.replaceChildren(next);
      }
      const lost = take === document.activeElement && !canTake;
      take.hidden = !canTake;
      if (lost) (editable ? pick : Dom.$('#task-screen')).focus({ preventScroll: true });
    }

    return { node, update };
  }

  TaskScreen.addPanel({ id: 'assignee', title: 'Persona asignada', order: 10, aside: true, mount });

  /* ---------- En la lista ---------- */

  List.addBadge({
    order: 10,
    key(task) {
      const person = personOf(task);
      return person ? JSON.stringify([person.id, person.name, person.color, person.active]) : '';
    },
    render(task) {
      const person = personOf(task);
      if (!person) return null;
      const face = avatar(person, { size: 22 });
      const label = `Asignada a ${person.active ? person.name : `${person.name} (de baja)`}`;
      face.setAttribute('aria-label', label);
      face.title = label;
      face.classList.add('assignee-badge');
      return face;
    },
  });
})();
