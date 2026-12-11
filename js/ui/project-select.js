'use strict';
// Las opciones de un desplegable de proyectos.
const ProjectSelect = (() => {
  const NEW = '__nuevo__';

  const drawn = new WeakMap(); // evita rehacer el desplegable en cada tecla
  // newName: proyecto aún sin crear que se ofrece, y se elige, además de los que hay.
  function fill(select, value, newName = null) {
    const { projects } = App.data();
    const last = drawn.get(select);
    if (!last || last.projects !== projects || last.newName !== newName) {
      drawn.set(select, { projects, newName });
      select.replaceChildren(
        new Option('Sin proyecto', ''),
        ...projects.map((p) => new Option(p.name, p.id)),
        ...(newName ? [new Option(`Crear «${newName}»`, NEW)] : [])
      );
    }
    select.value = newName ? NEW : value || '';
  }

  return { NEW, fill };
})();
