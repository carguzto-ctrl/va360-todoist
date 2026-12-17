'use strict';
// Pantalla del equipo: usuarios, roles y qué proyectos ve cada uno.
(() => {
  const { $, el, icon } = Dom;
  const NAME = 'equipo';
  const screen = $('#team-screen');
  const isMe = (user) => user.id === Session.user?.id;

  /* ---------- Lista de personas ---------- */

  function access(user) {
    if (user.role === 'admin') return ['Todos los proyectos'];
    const state = App.data();
    const projects = state.projects.filter((p) => Permissions.can(user, 'project.view', p, state));
    if (!projects.length) return ['Ningún proyecto'];
    return projects.map((p) => el('span', { class: 'tag' }, ProjectMark.mark(p), el('span', { title: p.name }, p.name)));
  }

  const badge = (user) => (isMe(user) ? el('span', { class: 'you' }, 'Tú') : null);

  function activeRow(user) {
    return el('li', { class: 'member' },
      Access.person(user, { size: 38, badge: badge(user) }),
      el('span', { class: 'member-access', role: 'group', 'aria-label': 'Proyectos que ve' }, ...access(user)),
      el('button', {
        type: 'button', class: 'icon-btn', 'data-id': user.id, title: 'Editar',
        'aria-label': `Editar a ${user.name}`, onclick: () => open(user.id),
      }, icon('pencil')));
  }

  function inactiveRow(user) {
    return el('li', { class: 'member inactive' },
      Access.person(user, { size: 38 }),
      el('button', {
        type: 'button', class: 'ghost', 'data-id': user.id,
        'aria-label': `Reactivar a ${user.name}`, onclick: () => reactivate(user),
      }, 'Reactivar'));
  }

  function draw() {
    const { users } = App.data();
    const active = users.filter((u) => u.active);
    const inactive = users.filter((u) => !u.active);
    // Se redibuja entera: conserva el foco de teclado.
    const focusedId = document.activeElement?.closest?.('.member')
      && document.activeElement.dataset.id;
    $('#members').replaceChildren(...active.map(activeRow));
    $('#inactive-members').replaceChildren(...inactive.map(inactiveRow));
    $('#team-inactive').hidden = !inactive.length;
    $('#team-empty').hidden = users.length > 1;
    if (focusedId) screen.querySelector(`.member [data-id="${CSS.escape(focusedId)}"]`)?.focus();
  }

  /* ---------- La pantalla ---------- */

  const allowed = () => App.can('user.manage');

  function update() {
    if (!allowed()) return false; // a la lista
    draw();
  }

  function show() {
    if (!allowed()) return false;
    draw();
    document.title = 'Equipo · Al día';
    screen.focus({ preventScroll: true });
  }

  function hide() {
    dialog.close(''); // dentro de una pantalla oculta no se vería, pero bloquearía la página
  }

  Router.add(NAME, { show, hide, update });

  /* ---------- En la barra lateral ---------- */

  const link = el('button', {
    type: 'button', class: 'nav-item',
    onclick: () => { Sidebar.toggle(false); Router.go(NAME); },
  }, icon('team'), el('span', { class: 'name' }, 'Equipo'));
  $('#team-slot').append(link);

  App.addPart({
    render() {
      link.hidden = !allowed();
      if (Router.current.name === NAME) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    },
  });

  /* ---------- Crear y editar ---------- */

  const dialog = $('#user-dialog');
  const nameBox = $('#u-name');
  const errorBox = $('#u-error');
  const roleBox = $('#u-role');
  const color = Dom.swatches($('#u-color'));
  let editing = null; // null = persona nueva

  const CAN_DO = {
    admin: 'Ve y gestiona todo: proyectos, personas y copias.',
    member: 'Trabaja en los proyectos que se le den y puede crear otros.',
    guest: 'Mira y comenta en los proyectos que se le den, sin cambiar nada.',
  };
  roleBox.append(...Model.ROLES.map(({ key, name }) =>
    el('label', { class: 'role' },
      el('input', { type: 'radio', name: 'role', value: key }),
      el('span', {}, el('strong', {}, name), el('span', { class: 'role-can' }, CAN_DO[key])))));

  // Siempre tiene que quedar alguien que pueda administrar.
  const isOnlyAdmin = (user) =>
    user.role === 'admin' && !App.data().users.some((u) => u.id !== user.id && u.active && u.role === 'admin');

  function open(id) {
    const user = id && Store.user(id);
    editing = user ? id : null;
    const locked = Boolean(user) && isOnlyAdmin(user);
    $('#user-dialog-title').textContent = user ? 'Editar persona' : 'Añadir persona';
    $('#u-save').textContent = user ? 'Guardar' : 'Añadir';
    nameBox.value = user ? user.name : '';
    color.value = user ? user.color : Store.freeUserColor();
    roleBox.querySelector(`[value="${user ? user.role : 'member'}"]`).checked = true;
    roleBox.disabled = locked;
    $('#u-locked').hidden = !locked;
    $('#u-leave').hidden = !user || locked;
    $('#u-leave').textContent = user && isMe(user) ? 'Darme de baja' : 'Dar de baja';
    showError('');
    dialog.showModal();
  }

  function showError(message) {
    errorBox.textContent = message;
    if (message) nameBox.setAttribute('aria-invalid', 'true');
    else nameBox.removeAttribute('aria-invalid');
  }

  const sameName = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

  function nameError(name) {
    if (!name) return 'Escribe un nombre.';
    const twin = App.data().users.find((u) => u.id !== editing && sameName(u.name, name));
    if (!twin) return '';
    return twin.active
      ? `Ya hay una persona que se llama ${twin.name}.`
      : `${twin.name} ya está en el equipo, de baja: puedes reactivar su perfil.`;
  }

  $('#user-form').addEventListener('submit', (e) => {
    e.preventDefault(); // se cierra solo si el nombre vale
    const name = nameBox.value.replace(/\s+/g, ' ').trim();
    const error = nameError(name);
    if (error) {
      showError(error);
      nameBox.focus();
      return;
    }
    const data = { name, color: color.value, role: roleBox.querySelector(':checked').value };
    dialog.close('');
    save(data);
  });

  nameBox.addEventListener('input', () => showError(''));

  function save(data) {
    if (!editing) {
      if (App.attempt(() => Store.addUser(data))) App.toast(`${data.name} ya puede entrar`);
      return;
    }
    // Quien deja de ser Admin no podría arreglarlo después: que pueda deshacerlo.
    const demoted = isMe(Store.user(editing)) && data.role !== 'admin';
    App.change(() => Store.updateUser(editing, data), demoted ? 'Ya no eres Admin' : '');
  }

  /* ---------- Bajas ---------- */

  function reactivate(user) {
    App.change(() => Store.updateUser(user.id, { active: true }), `${user.name} vuelve al equipo`);
  }

  $('#u-leave').addEventListener('click', () => {
    const user = Store.user(editing);
    dialog.close('');
    const message = isMe(user) ? 'Te has dado de baja' : `${user.name} está de baja`;
    App.change(() => Store.updateUser(user.id, { active: false }), message);
  });

  $('#new-user').addEventListener('click', () => open(null));
})();
