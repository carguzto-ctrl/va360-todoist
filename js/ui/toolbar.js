'use strict';
// Cabecera de la lista (título y búsqueda), agrupación y filtros.
const Toolbar = (() => {
  const { $, el, icon, dot } = Dom;
  const { ui } = App;

  /* ---------- Cabecera ---------- */

  function renderHead() {
    const project = App.currentProject();
    const view = App.currentView();
    const title = project ? project.name : view.title || view.label;
    $('#title').replaceChildren(...(project ? [ProjectMark.mark(project)] : []), el('span', {}, title));
    $('#edit-project').hidden = !project || !App.can('project.edit', project);
    document.title = `${title} · Al día`;
  }

  /* ---------- Agrupación y filtros ---------- */

  // Dentro de un proyecto no tiene sentido agrupar por proyecto.
  const groupMode = () =>
    ui.view === 'done' ? 'done' : App.currentProject() && ui.group === 'project' ? 'date' : ui.group;

  function renderGroup() {
    const modes = [['date', 'Fecha'], ['project', 'Proyecto'], ['color', 'Color']];
    const group = $('#group');
    const focused = group.contains(document.activeElement) && document.activeElement.dataset.mode;
    group.hidden = ui.view === 'done';
    group.replaceChildren(
      ...modes
        .filter(([m]) => m !== 'project' || !App.currentProject())
        .map(([m, label]) =>
          el('button', { type: 'button', 'data-mode': m, 'aria-pressed': String(groupMode() === m) }, label))
    );
    if (focused) group.querySelector(`[data-mode="${focused}"]`)?.focus();
  }

  function renderColors() {
    const filter = $('#color-filter');
    const byId = App.projectsById();
    const inView = Core.filterTasks(App.data().tasks, { ...ui, color: null }, byId, App.today);
    const used = new Set(inView.map((t) => Core.colorOf(t, byId)));
    if (ui.color) used.add(ui.color); // que siempre se pueda quitar el filtro
    const colors = Core.COLORS.filter((c) => used.has(c.key));
    const focused = filter.contains(document.activeElement) && document.activeElement.dataset.key;
    filter.hidden = colors.length < 2 && !ui.color;
    filter.classList.toggle('active', Boolean(ui.color));
    filter.replaceChildren(
      ...colors.map((c) => {
        const label = `Ver solo ${c.name.toLowerCase()}`;
        return el('button', {
          type: 'button', 'data-key': c.key, title: label,
          'aria-label': label, 'aria-pressed': String(ui.color === c.key),
        }, dot(c.key));
      })
    );
    if (focused) filter.querySelector(`[data-key="${focused}"]`)?.focus();
  }

  function renderDay() {
    const chip = $('#day-chip');
    chip.hidden = !ui.day;
    if (!ui.day) return;
    chip.replaceChildren(Core.longDate(ui.day), icon('x'));
    chip.setAttribute('aria-label', `Quitar filtro: ${Core.longDate(ui.day)}`);
  }

  function render() {
    renderHead();
    renderGroup();
    renderColors();
    renderDay();
    $('#tools').hidden = !App.data().tasks.length;
  }

  $('#group').addEventListener('click', (e) => {
    const mode = e.target.closest('button')?.dataset.mode;
    if (mode) App.setUI({ group: mode });
  });
  $('#color-filter').addEventListener('click', (e) => {
    const key = e.target.closest('button')?.dataset.key;
    if (key) App.setUI({ color: ui.color === key ? null : key });
  });
  $('#day-chip').addEventListener('click', () => App.setUI({ day: null }));

  /* ---------- Búsqueda ---------- */

  const search = $('#search');
  search.addEventListener('input', () => App.setUI({ q: search.value }));
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    search.value = '';
    App.setUI({ q: '' });
    search.blur();
  });

  App.addPart({ reset: () => { search.value = ''; } });

  return { search, groupMode, render };
})();
