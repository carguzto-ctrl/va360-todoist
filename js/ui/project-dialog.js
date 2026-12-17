'use strict';
// Ventana para crear, editar y eliminar un proyecto: nombre, color, icono y quién lo ve.
const ProjectDialog = (() => {
  const { $, el, plural } = Dom;
  const dialog = $('#project-dialog');
  const body = $('#p-body');
  const nameBox = $('#p-name');
  const peopleBox = $('#p-people');
  let editing = null; // id; null = nuevo
  let initial = null; // lo que había al abrir

  const color = Dom.swatches($('#p-color'), { onchange: preview });
  const icon = iconPicker($('#p-icon'));

  /* ---------- Icono y vista previa ---------- */

  function iconPicker(box) {
    const option = (key, label, drawing) =>
      el('label', { class: 'icon-option', title: label },
        el('input', { type: 'radio', name: 'project-icon', value: key, 'aria-label': label }),
        el('span', {}, drawing));
    box.replaceChildren(
      option('', 'Sin icono', Dom.dot()),
      ...ProjectIcons.all.map(({ key, name }) => option(key, name, ProjectIcons.icon(key)))
    );
    box.addEventListener('change', preview);
    // Un icono que esta versión no conoce (vino de una más nueva) se conserva mientras no se elija otro.
    // Entonces no se marca ninguna opción, para que elegir «Sin icono» también cuente como cambio.
    let unknown = null;
    return {
      get value() {
        const checked = box.querySelector('input:checked');
        return checked ? checked.value || null : unknown;
      },
      set value(key) {
        unknown = key && !ProjectIcons.has(key) ? key : null;
        for (const input of box.querySelectorAll('input')) input.checked = !unknown && input.value === (key || '');
      },
    };
  }

  function preview() {
    $('#p-icon').dataset.color = color.value;
    $('#p-preview').replaceChildren(ProjectMark.mark({ color: color.value, icon: icon.value }));
  }

  /* ---------- Quién lo ve ---------- */

  const roleName = (user) => Model.ROLES.find((r) => r.key === user.role).name;

  // Por qué alguien lo ve sin que nadie le dé acceso, o null.
  function alwaysSees(user, ownerId) {
    if (user.role === 'admin') return 've todos los proyectos';
    if (user.id === ownerId) return user.id === Session.user?.id ? 'el proyecto es tuyo' : 'el proyecto es suyo';
    return null;
  }

  function person(user, { reason, member }) {
    const me = user.id === Session.user?.id;
    return el('label', { class: reason ? 'person locked' : 'person' },
      el('input', {
        type: 'checkbox', value: user.id, checked: Boolean(reason) || member, disabled: Boolean(reason),
      }),
      el('span', { 'aria-hidden': 'true' }, Dom.avatar(user, { size: 28 })), // el nombre ya va al lado
      el('span', { class: 'person-name' }, me ? `${user.name} (tú)` : user.name),
      el('span', { class: 'person-role' }, reason ? `${roleName(user)} · ${reason}` : roleName(user)));
  }

  function fillPeople(project) {
    const users = App.data().users.filter((u) => u.active);
    const ownerId = project ? project.ownerId : Session.user?.id;
    const members = new Set(project ? Store.projectMembers(project.id).map((u) => u.id) : []);
    const rows = users
      .map((user) => ({ user, reason: alwaysSees(user, ownerId), member: members.has(user.id) }))
      .sort((a, b) => Boolean(b.reason) - Boolean(a.reason)); // primero, quienes lo ven siempre
    const alone = users.length === 1;
    $('#p-access').hidden = !users.length || Boolean(project && !App.can('project.members', project));
    $('#p-alone').hidden = !alone;
    peopleBox.replaceChildren(...(alone ? [] : rows.map(({ user, ...access }) => person(user, access))));
  }

  // Las casillas que ya no están como al abrir (el.checked de entonces es defaultChecked).
  const changedPeople = () =>
    [...peopleBox.querySelectorAll('input:enabled')].filter((box) => box.checked !== box.defaultChecked);

  /* ---------- Abrir ---------- */

  const fields = () => ({ name: nameBox.value.trim(), color: color.value, icon: icon.value });

  function open(id) {
    const p = (id && App.project(id)) || null;
    if (id && !p) return; // ya no existe o no se ve
    if (p ? !App.can('project.edit', p) : !App.can('project.create')) return; // los botones ya se ocultan
    editing = p && p.id;
    $('#project-dialog-title').textContent = p ? 'Editar proyecto' : 'Nuevo proyecto';
    $('#p-save').textContent = p ? 'Guardar' : 'Crear proyecto';
    $('#p-delete').hidden = !p || !App.can('project.delete', p);
    nameBox.value = p ? p.name : '';
    color.value = p ? p.color : Store.freeColor();
    icon.value = p && p.icon;
    fillPeople(p);
    preview();
    confirmDelete(false);
    initial = fields();
    dialog.returnValue = '';
    dialog.showModal();
    body.scrollTop = 0;
  }

  /* ---------- Guardar ---------- */

  // `required` da por bueno un nombre hecho de espacios.
  dialog.querySelector('form').addEventListener('submit', (e) => {
    if (nameBox.value.trim()) return;
    e.preventDefault();
    nameBox.value = '';
    nameBox.reportValidity();
  });

  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    if (editing) save(editing);
    else create();
  });

  // O se crea con las personas elegidas o no se crea: a medias, nadie sabría que falta compartirlo.
  function create() {
    const invited = changedPeople().map((box) => box.value);
    const project = App.attempt(() => {
      const created = Store.addProject(fields());
      try {
        if (invited.length) Store.setProjectMembers(created.id, invited);
      } catch (err) {
        Store.removeProject(created.id);
        throw err;
      }
      return created;
    });
    if (project) App.goTo(project.id);
  }

  // Solo lo que se cambió aquí: en otra pestaña pudo cambiar lo demás.
  function save(id) {
    if (!App.project(id)) {
      App.toast('Ese proyecto ya no existe o ya no lo ves: los cambios no se han guardado.');
      return;
    }
    const patch = Object.fromEntries(Object.entries(fields()).filter(([key, value]) => value !== initial[key]));
    const people = changedPeople();
    const edits = [];
    if (people.length) edits.push(() => Store.setProjectMembers(id, membersWith(id, people)));
    if (Object.keys(patch).length) edits.push(() => Store.updateProject(id, patch));
    if (!edits.length) return;
    // Para quien lo usa es un solo cambio: un aviso, y Deshacer lo deshace entero.
    App.change(() => {
      // Si falla una parte, se deshace lo ya hecho: o se guarda todo o nada.
      const results = [];
      try {
        for (const edit of edits) results.push(edit());
      } catch (err) {
        [...results].reverse().forEach((r) => r.undo());
        throw err;
      }
      return {
        undo: () => [...results].reverse().forEach((r) => r.undo()),
        unassigned: results.flatMap((r) => r.unassigned),
      };
    }, 'Proyecto guardado');
  }

  function membersWith(projectId, boxes) {
    const ids = new Set(Store.projectMembers(projectId).map((u) => u.id));
    for (const { checked, value } of boxes) {
      if (checked) ids.add(value);
      else ids.delete(value);
    }
    return [...ids];
  }

  /* ---------- Eliminar ---------- */

  const tasksOf = (id) => App.data().tasks.filter((t) => t.projectId === id);
  // Sus tareas se quedan sin proyecto, y así quien lo elimina puede dejar de ver algunas.
  const lostWith = (id) => tasksOf(id).filter((t) => !App.can('task.view', { ...t, projectId: null })).length;

  function confirmDelete(asking) {
    body.inert = asking;
    $('#p-actions').hidden = asking;
    $('#p-confirm').hidden = !asking;
    if (asking) $('#p-keep').focus(); // lee también el aviso: es su descripción
  }

  function remove() {
    const p = App.project(editing);
    dialog.close('');
    if (!p) return;
    const had = tasksOf(p.id).length;
    const lost = lostWith(p.id);
    const undo = App.attempt(() => Store.removeProject(p.id));
    if (!undo) return;
    App.goTo('all');
    const rest = lost ? `; dejas de ver ${plural(lost, 'tarea', 'tareas')}` : had ? '; sus tareas quedan sin proyecto' : '';
    App.toast(`«${p.name}» eliminado${rest}`, () => { undo(); App.goTo(p.id); });
  }

  $('#p-delete').addEventListener('click', () => {
    const lost = lostWith(editing);
    if (!lost) return remove();
    $('#p-confirm-text').textContent = 'Sin proyecto, una tarea solo la ven quien la creó, la persona asignada '
      + `y los Admin. Si lo eliminas, dejarás de ver ${plural(lost, 'tarea', 'tareas')}.`;
    confirmDelete(true);
  });
  $('#p-remove').addEventListener('click', remove);
  $('#p-keep').addEventListener('click', () => {
    confirmDelete(false);
    $('#p-delete').focus();
  });

  $('#new-project').addEventListener('click', () => open(null));
  $('#edit-project').addEventListener('click', () => open(App.ui.view));

  return { open };
})();
