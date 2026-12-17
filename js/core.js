'use strict';
// Lógica pura: fechas, lectura de la entrada rápida, filtros y agrupación. No toca el DOM.
const Core = (() => {
  // Los valores de cada color viven en styles.css ([data-color="…"]).
  const COLORS = [
    { key: 'rojo', name: 'Rojo' },
    { key: 'naranja', name: 'Naranja' },
    { key: 'amarillo', name: 'Amarillo' },
    { key: 'verde', name: 'Verde' },
    { key: 'turquesa', name: 'Turquesa' },
    { key: 'azul', name: 'Azul' },
    { key: 'violeta', name: 'Violeta' },
    { key: 'rosa', name: 'Rosa' },
    { key: 'gris', name: 'Gris' },
  ];
  const isColor = (key) => COLORS.some((c) => c.key === key);

  /* ---------- Fechas (siempre 'AAAA-MM-DD' en hora local) ---------- */

  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromISO = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const isISO = (s) =>
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;
  const todayISO = () => toISO(new Date());
  const addDays = (iso, n) => {
    const d = fromISO(iso);
    d.setDate(d.getDate() + n);
    return toISO(d);
  };
  // Math.round absorbe la hora de más o de menos de los cambios de horario.
  const diffDays = (a, b) => Math.round((fromISO(a) - fromISO(b)) / 864e5);
  // JS: 0 = domingo
  const nextWeekday = (today, wd) => addDays(today, (wd - fromISO(today).getDay() + 7) % 7 || 7);

  const fmt = {
    weekdayLong: new Intl.DateTimeFormat('es', { weekday: 'long' }),
    weekdayShort: new Intl.DateTimeFormat('es', { weekday: 'short' }),
    month: new Intl.DateTimeFormat('es', { month: 'short' }),
    full: new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }),
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const weekdayShort = (iso) => fmt.weekdayShort.format(fromISO(iso)).replace('.', '');
  const monthShort = (iso) => fmt.month.format(fromISO(iso)).replace('.', '');
  const longDate = (iso) => cap(fmt.full.format(fromISO(iso)));

  function dueLabel(iso, today) {
    const d = diffDays(iso, today);
    if (d === 0) return 'Hoy';
    if (d === 1) return 'Mañana';
    if (d === -1) return 'Ayer';
    if (d < 0 && d >= -30) return `Hace ${-d} días`;
    if (d > 0 && d < 7) return cap(fmt.weekdayLong.format(fromISO(iso)));
    const date = fromISO(iso);
    const year = date.getFullYear() === fromISO(today).getFullYear() ? '' : ` ${date.getFullYear()}`;
    return `${date.getDate()} ${monthShort(iso)}${year}`;
  }

  /* ---------- Entrada rápida: "Pagar la luz mañana #Casa @Ana !" ---------- */

  // Sin tildes y en minúsculas, conservando la longitud para que los índices sigan valiendo.
  const fold = (s) =>
    Array.from(s.normalize('NFC'), (c) => {
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      return base.length === c.length ? base : c;
    }).join('');
  const slug = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, '');

  const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MONTH_RE =
    'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|' +
    MONTHS.join('|');
  const WD_RE = WEEKDAYS.join('|');

  const DATE_RE = new RegExp(
    '(?<![\\p{L}\\p{N}/#@_-])' + // ni dentro de un #proyecto o un @nombre
      '(?:(?:para|hasta|antes de|antes del)\\s+)?(?:(?:el|este|proximo)\\s+)*' +
      '(?:' +
      '(?<pasado>pasado\\s+manana)|(?<manana>manana)|(?<hoy>hoy)|' +
      `(?:(?:${WD_RE}),?\\s+)?(?<d1>\\d{1,2})\\s+(?:de\\s+)?(?<mes>${MONTH_RE})(?:\\s+(?:del?\\s+)?(?<y1>\\d{4}))?|` +
      '(?<d2>\\d{1,2})/(?<m2>\\d{1,2})(?:/(?<y2>\\d{4}|\\d{2}))?|' +
      `(?<wd>${WD_RE})(?!,?\\s+\\d)|` +
      '(?:en|dentro de)\\s+(?<n>\\d{1,3}|una?)\\s+(?<unit>dias?|semanas?)' +
      ')(?![\\p{L}\\p{N}/])',
    'gu'
  );
  // "por la mañana", "cada lunes", "informe del lunes"… no son fechas límite.
  const NOT_A_DEADLINE = /(?:^|\s)(?:de|del|la|las|los|cada)\s+$/;

  function buildDate(y, m, d, today) {
    const make = (year) => {
      const iso = `${year}-${pad(m)}-${pad(d)}`;
      return isISO(iso) ? iso : null;
    };
    if (y) return make(y.length === 2 ? 2000 + Number(y) : Number(y));
    const year = fromISO(today).getFullYear();
    const iso = make(year);
    return iso && iso >= today ? iso : make(year + 1);
  }

  function resolveDate(g, today) {
    if (g.hoy) return today;
    if (g.manana) return addDays(today, 1);
    if (g.pasado) return addDays(today, 2);
    if (g.wd) return nextWeekday(today, WEEKDAYS.indexOf(g.wd));
    if (g.n) {
      const n = /^un/.test(g.n) ? 1 : Number(g.n);
      return addDays(today, g.unit.startsWith('semana') ? n * 7 : n);
    }
    if (g.mes) return buildDate(g.y1, MONTHS.indexOf(g.mes.slice(0, 3)) + 1, Number(g.d1), today);
    return buildDate(g.y2, Number(g.m2), Number(g.d2), today);
  }

  function findDate(text, today) {
    const folded = fold(text);
    let found = null;
    for (const m of folded.matchAll(DATE_RE)) {
      if (NOT_A_DEADLINE.test(folded.slice(0, m.index))) continue;
      const iso = resolveDate(m.groups, today);
      if (iso) found = { iso, start: m.index, end: m.index + m[0].length };
    }
    return found;
  }

  function matchProject(tag, projects) {
    const key = slug(tag);
    const exact = projects.find((p) => slug(p.name) === key);
    if (exact) return exact;
    if (key.length < 2) return null;
    const starts = projects.filter((p) => slug(p.name).startsWith(key));
    return starts.length === 1 ? starts[0] : null;
  }

  // Id de la única persona a la que se puede referir, o null. `me` es quien escribe: @yo.
  function matchPerson(tag, users, me) {
    const key = slug(tag);
    const only = (list) => (list.length === 1 ? list[0].id : null);
    const exact = users.filter((u) => slug(u.name) === key);
    if (exact.length) return only(exact);
    if (key === 'yo' && me) return me;
    return key.length < 2 ? null : only(users.filter((u) => slug(u.name).startsWith(key)));
  }

  // @nombre como palabra suelta: ni un correo (ana@x.com) ni una dirección (@x.com).
  const PERSON_RE = /(?<!\S)@(\p{L}[\p{L}\p{N}_-]*)(?![\p{L}\p{N}_-]|[.@/][\p{L}\p{N}])/gu;

  // El último @nombre que sea de alguien; los demás se quedan como texto.
  function findPerson(text, users, me) {
    let found = null;
    for (const m of text.matchAll(PERSON_RE)) {
      const id = matchPerson(m[1], users, me);
      if (id) found = { id, start: m.index, end: m.index + m[0].length };
    }
    return found;
  }

  // skip: { due, project, assignee, star } → partes que el usuario ya fijó a mano y no se leen del texto.
  // Devuelve { title, due?, project?: { id } | { name }, assigneeId?, star? }.
  function parse(input, { today, projects, users = [], me = null, skip = {} }) {
    const text = input.normalize('NFC');
    const out = {};
    const cuts = [];

    if (!skip.due) {
      const f = findDate(text, today);
      if (f) {
        out.due = f.iso;
        cuts.push(f);
      }
    }
    if (!skip.project) {
      const m = [...text.matchAll(/(?<!\S)#(\p{L}[\p{L}\p{N}_-]*)/gu)].pop();
      if (m) {
        const p = matchProject(m[1], projects);
        out.project = p ? { id: p.id } : { name: cap(m[1].replace(/_/g, ' ').trim()) };
        cuts.push({ start: m.index, end: m.index + m[0].length });
      }
    }
    if (!skip.assignee) {
      const p = findPerson(text, users, me);
      if (p) {
        out.assigneeId = p.id;
        cuts.push(p);
      }
    }
    if (!skip.star) {
      const m = /(?<!\S)!+(?!\S)/.exec(text);
      if (m) {
        out.star = true;
        cuts.push({ start: m.index, end: m.index + m[0].length });
      }
    }

    let title = text;
    for (const c of cuts.sort((a, b) => b.start - a.start)) {
      title = `${title.slice(0, c.start)} ${title.slice(c.end)}`;
    }
    out.title = title.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/[\s,;:]+$/, '').trim();
    // "Mañana" a secas es un título, no una tarea vacía.
    if (!out.title) return { title: text.replace(/\s+/g, ' ').trim() };
    return out;
  }

  /* ---------- Filtros, orden y grupos ---------- */

  const colorOf = (task, projectsById) =>
    task.color || (task.projectId && projectsById.get(task.projectId)?.color) || null;

  // ui: { view: 'today' | 'all' | 'mine' | 'done' | <id de proyecto>, day, color, q, me }
  // me: id de quien mira, o null (entonces «Asignadas a mí» está vacía).
  function filterTasks(tasks, ui, projectsById, today) {
    const q = fold(ui.q || '').trim();
    return tasks.filter((t) => {
      if (ui.view === 'done') {
        if (!t.done) return false;
      } else {
        if (t.done) return false;
        if (ui.view === 'today') {
          if (!t.due || t.due > today) return false;
        } else if (ui.view === 'mine') {
          if (!ui.me || t.assigneeId !== ui.me) return false;
        } else if (ui.view !== 'all' && t.projectId !== ui.view) return false;
        if (ui.day && t.due !== ui.day) return false;
      }
      if (ui.color && colorOf(t, projectsById) !== ui.color) return false;
      if (q) {
        const project = projectsById.get(t.projectId)?.name || '';
        if (!fold(`${t.title}\n${t.notes}\n${project}`).includes(q)) return false;
      }
      return true;
    });
  }

  const LATE = '9999-12-31';
  function compareTasks(a, b) {
    if (a.done && b.done) return b.done - a.done;
    if (a.star !== b.star) return a.star ? -1 : 1;
    const da = a.due || LATE;
    const db = b.due || LATE;
    if (da !== db) return da < db ? -1 : 1;
    return a.created - b.created;
  }

  const DATE_GROUPS = [
    ['late', 'Atrasadas'],
    ['today', 'Hoy'],
    ['tomorrow', 'Mañana'],
    ['week', 'Próximos 7 días'],
    ['later', 'Más adelante'],
    ['none', 'Sin fecha'],
  ];
  function dateGroup(due, today) {
    if (!due) return 'none';
    const d = diffDays(due, today);
    if (d < 0) return 'late';
    if (d === 0) return 'today';
    if (d === 1) return 'tomorrow';
    return d <= 7 ? 'week' : 'later';
  }

  // Devuelve solo grupos con tareas: [{ key, label, color, tasks }]
  function groupTasks(tasks, mode, projects, today) {
    const byId = new Map(projects.map((p) => [p.id, p]));
    let defs;
    let keyOf;
    if (mode === 'done') {
      defs = [{ key: 'done', label: 'Completadas' }];
      keyOf = () => 'done';
    } else if (mode === 'project') {
      defs = [
        ...projects.map((p) => ({ key: p.id, label: p.name, color: p.color })),
        { key: '', label: 'Sin proyecto' },
      ];
      keyOf = (t) => t.projectId || '';
    } else if (mode === 'color') {
      defs = [
        ...COLORS.map((c) => ({ key: c.key, label: c.name, color: c.key })),
        { key: '', label: 'Sin color' },
      ];
      keyOf = (t) => colorOf(t, byId) || '';
    } else {
      defs = DATE_GROUPS.map(([key, label]) => ({ key, label }));
      keyOf = (t) => dateGroup(t.due, today);
    }
    const buckets = new Map(defs.map((d) => [d.key, []]));
    for (const t of [...tasks].sort(compareTasks)) buckets.get(keyOf(t)).push(t);
    return defs
      .filter((d) => buckets.get(d.key).length)
      .map((d) => ({ ...d, tasks: buckets.get(d.key) }));
  }

  return {
    COLORS, isColor, isISO, todayISO, addDays, diffDays, nextWeekday,
    weekdayShort, monthShort, longDate, dueLabel, slug,
    parse, colorOf, filterTasks, groupTasks,
  };
})();
