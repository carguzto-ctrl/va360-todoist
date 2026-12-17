'use strict';
// Franja de los próximos 14 días: la carga de cada uno y el filtro por día.
const Horizon = (() => {
  const { $, el, plural } = Dom;
  const { ui } = App;

  const DAYS = 14;
  const MAX_BARS = 6;

  function render() {
    const box = $('#horizon');
    box.hidden = ui.view === 'done';
    if (box.hidden) return;

    const { today } = App;
    const byId = App.projectsById();
    const scope = { ...ui, day: null, view: ui.view === 'today' ? 'all' : ui.view };
    const byDay = new Map();
    for (const t of Core.filterTasks(App.data().tasks, scope, byId, today)) {
      if (!t.due) continue;
      if (!byDay.has(t.due)) byDay.set(t.due, []);
      byDay.get(t.due).push(t);
    }

    const focused = document.activeElement?.closest?.('.day')?.dataset.day;
    const cells = [];
    for (let i = 0; i < DAYS; i++) {
      const iso = Core.addDays(today, i);
      const tasks = byDay.get(iso) || [];
      const num = Number(iso.slice(8));
      const wd = Core.weekdayShort(iso);
      const label = `${Core.longDate(iso)}: ${plural(tasks.length, 'tarea', 'tareas')}`;
      const colors = tasks.map((t) => Core.colorOf(t, byId)).sort();
      const shown = tasks.length > MAX_BARS ? MAX_BARS - 1 : tasks.length;
      cells.push(
        el('button', {
          type: 'button',
          class: `day${i === 0 ? ' today' : ''}${['sáb', 'dom'].includes(wd) ? ' weekend' : ''}`,
          'data-day': iso,
          'aria-pressed': String(ui.day === iso),
          'aria-label': label,
          title: label,
        },
          el('span', { class: 'wd' }, num === 1 ? Core.monthShort(iso) : wd),
          el('span', { class: 'num' }, String(num)),
          el('span', { class: 'bars' },
            tasks.length > shown && el('span', {}, `+${tasks.length - shown}`),
            ...colors.slice(0, shown).map((c) => el('i', { 'data-color': c }))))
      );
    }
    const left = box.scrollLeft;
    box.replaceChildren(...cells);
    box.scrollLeft = left;
    if (focused) box.querySelector(`[data-day="${focused}"]`)?.focus();
  }

  $('#horizon').addEventListener('click', (e) => {
    const iso = e.target.closest('.day')?.dataset.day;
    if (!iso) return;
    if (ui.day === iso) App.setUI({ day: null });
    else App.setUI({ day: iso, view: ui.view === 'today' ? 'all' : ui.view });
  });

  return { render };
})();
