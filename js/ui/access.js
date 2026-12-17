'use strict';
// Entrar eligiendo un perfil y saber quién usa la app.
const Access = (() => {
  const { $, el } = Dom;

  /* ---------- Cómo se muestra una persona ---------- */

  const roleName = (role) => Model.ROLES.find((r) => r.key === role).name;

  // Avatar, nombre y rol. badge: nodo opcional junto al nombre.
  function person(user, { size = 34, badge } = {}) {
    const face = Dom.avatar(user, { size });
    face.setAttribute('aria-hidden', 'true'); // el nombre ya está al lado
    return el('span', { class: 'person' }, face,
      el('span', { class: 'who' },
        el('span', { class: 'who-name' }, el('span', { title: user.name }, user.name), badge),
        el('span', { class: 'who-role' }, roleName(user.role))));
  }

  /* ---------- Cambio de usuario ---------- */

  // Que no quede a la vista nada de quien estaba: filtros, textos a medias, ventanas ni avisos.
  function clean() {
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close(''));
    App.goTo('all');
    $('#toast').replaceChildren();
  }

  let shownId; // quién estaba la última vez que se miró

  function signOut() {
    TaskScreen.saveText();
    clean();
    shownId = null;
    Session.signOut();
  }

  // También cambia desde fuera: otra pestaña sale, entra con otro usuario o da de baja a este.
  function checkUser() {
    const id = Session.user?.id ?? null;
    if (id === shownId) return;
    const hadUser = Boolean(shownId);
    shownId = id;
    if (hadUser) clean();
    else $('#toast').replaceChildren();
  }

  Store.ready.then(() => {
    shownId = Session.user?.id ?? null;
    Store.subscribe(checkUser);
  });

  /* ---------- La puerta ---------- */

  const NAME = 'entrar';
  let intended = null; // adónde se quería ir

  // Sin sesión, todas las direcciones llevan aquí; con ella, a donde se iba o a la lista.
  Router.guard((route) => {
    if (!Session.user) {
      if (route.name !== NAME) intended = route;
      return { name: NAME };
    }
    return route.name === NAME ? intended || { name: '' } : null;
  });

  /* ---------- Pantalla de acceso ---------- */

  const screen = $('#access-screen');
  const welcome = $('#welcome'); // sin usuarios: crear el primero
  const picker = $('#picker'); // con usuarios: elegir quién entra
  const nameBox = $('#welcome-name');
  const color = Dom.swatches($('#welcome-color'));
  let drawn = null; // los usuarios dibujados

  function enter(id) {
    App.attempt(() => Session.signIn(id));
  }

  function draw(users) {
    const focusedId = document.activeElement?.closest?.('.profile')?.dataset.id;
    welcome.hidden = users.length > 0;
    picker.hidden = !users.length;
    $('#profiles').replaceChildren(...users.map((user) =>
      el('li', {}, el('button', {
        type: 'button', class: 'profile', 'data-id': user.id, onclick: () => enter(user.id),
      }, person(user, { size: 42 })))));
    if (focusedId) $(`.profile[data-id="${CSS.escape(focusedId)}"]`)?.focus();
    // Tras importar una copia, lo que tenía el foco deja de estar a la vista.
    if (document.activeElement?.closest('[hidden]')) screen.focus({ preventScroll: true });
  }

  function update() {
    const { users, tasks } = App.data();
    const old = $('#welcome-old');
    old.hidden = !tasks.length;
    old.textContent = tasks.length === 1
      ? 'La tarea que ya tenías sigue aquí.'
      : `Las ${tasks.length} tareas que ya tenías siguen aquí.`;
    if (users === drawn) return;
    drawn = users;
    draw(users);
  }

  function show() {
    nameBox.value = '';
    color.value = Store.freeUserColor();
    document.title = 'Entrar · Al día';
    update();
    // En el móvil no: abriría el teclado sobre la bienvenida.
    const typing = !welcome.hidden && matchMedia('(min-width: 761px)').matches;
    (typing ? nameBox : screen).focus({ preventScroll: true });
  }

  function hide() {
    intended = null;
    drawn = null;
  }

  Router.add(NAME, { show, hide, update });

  welcome.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = App.attempt(() => Store.addUser({ name: nameBox.value, color: color.value }));
    if (user) enter(user.id);
  });

  $('#welcome-import').addEventListener('click', () => $('#import').click());

  /* ---------- Quién eres, en la barra lateral ---------- */

  const userBox = el('div', { class: 'user-person' });
  $('#user-slot').append(userBox,
    el('button', {
      type: 'button', class: 'icon-btn', id: 'switch-user',
      'aria-label': 'Cambiar de usuario', title: 'Cambiar de usuario', onclick: signOut,
    }, Dom.icon('switch')));

  App.addPart({
    render() {
      userBox.replaceChildren(...(Session.user ? [person(Session.user)] : []));
    },
  });

  return { person };
})();
