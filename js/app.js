'use strict';
// Arranque: une las partes de js/ui y atiende lo que no es de ninguna en particular.
(() => {
  /* ---------- Teclado, diálogos y cambio de día ---------- */

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]') || e.target.closest('input, textarea, select')) return;
    const target = { n: Composer.input, '/': Toolbar.search }[e.key.toLowerCase()];
    if (!target || target.closest('[hidden]')) return;
    e.preventDefault();
    target.focus();
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('dialog [data-close]');
    if (btn) btn.closest('dialog').close('');
  });

  setInterval(App.checkDay, 60000);
  document.addEventListener('visibilitychange', () => document.hidden || App.checkDay());

  /* ---------- Arranque ---------- */

  function start() {
    App.start();
    if (matchMedia('(min-width: 761px)').matches && !Composer.input.closest('[hidden]')) Composer.input.focus();
  }

  Store.ready.then(start);
})();
