'use strict';
// Pantalla de la lista: reúne sus partes y, al volver a ella, sigue por donde iba.
const ListScreen = (() => {
  const section = Dom.$('#list-screen');
  const main = Dom.$('.main');
  let scroll = 0;

  function update() {
    Toolbar.render();
    Horizon.render();
    Composer.render();
    List.render();
  }

  function show(param, from) {
    update();
    main.scrollTop = scroll;
    // El foco estaba en la pantalla que se acaba de ocultar: pasa a la tarea de la que se vuelve.
    const lost = document.activeElement === document.body || document.activeElement.closest('[hidden]');
    if (from && lost && !List.focusTask(from.param)) section.focus({ preventScroll: true });
  }

  function hide() {
    scroll = main.scrollTop;
  }

  Router.add('', { show, hide, update });
})();
