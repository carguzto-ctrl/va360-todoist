'use strict';
// Subtareas: su panel en la pantalla de la tarea y su insignia en la lista.
(() => {
  const { el, icon } = Dom;
  const MAX_TITLE = 300; // como el de una tarea

  const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
  function progressOf(taskId) {
    const all = Store.subtasksOf(taskId);
    return { done: all.filter((s) => s.done).length, total: all.length };
  }

  /* ---------- Una fila del panel ---------- */

  // La fila se crea una vez y luego solo se retoca: así no se pierden el foco ni lo que se está escribiendo.
  function createRow(editable, onremove) {
    let subtask;
    let dirty = false; // hay un título a medio escribir

    const check = el('button', {
      type: 'button', class: 'check', role: 'checkbox', disabled: !editable,
      onclick: () => App.change(() =>
        Store.updateSubtask(subtask.id, { done: subtask.done ? null : Date.now() })),
    }, el('span', {}, icon('check')));

    const title = !editable ? el('span', { class: 'subtask-title' }) : el('textarea', {
      class: 'subtask-title', rows: 1, maxlength: MAX_TITLE, enterkeyhint: 'done', 'aria-label': 'Título de la subtarea',
      oninput: () => { dirty = true; },
      onkeydown: (e) => {
        if (e.isComposing || !['Enter', 'Escape'].includes(e.key)) return;
        e.preventDefault();
        if (e.key === 'Escape') dirty = false;
        node.focus(); // al salir del campo se guarda o, si no hay nada que guardar, vuelve el título
      },
    });

    const remove = editable && el('button', {
      type: 'button', class: 'icon-btn subtask-remove', title: 'Eliminar subtarea',
      onclick: () => onremove(subtask.id),
      // El foco pasa a la siguiente: con la tecla sostenida se borrarían todas.
      onkeydown: (e) => e.repeat && e.preventDefault(),
    }, icon('x'));

    const node = el('li', { class: 'subtask', tabindex: -1 }, check, title, remove);

    function paint() {
      node.classList.toggle('done', Boolean(subtask.done));
      check.setAttribute('aria-checked', String(Boolean(subtask.done)));
      check.setAttribute('aria-label', `Completar: ${subtask.title}`);
      if (!editable) {
        title.textContent = subtask.title;
        return;
      }
      remove.setAttribute('aria-label', `Eliminar: ${subtask.title}`);
      const busy = dirty || title === document.activeElement;
      if (!busy && title.value !== subtask.title) title.value = subtask.title;
    }

    return {
      node,
      update(next) {
        subtask = next;
        paint();
      },
      save() {
        const text = dirty && oneLine(title.value);
        dirty = false;
        if (text) App.change(() => Store.updateSubtask(subtask.id, { title: text })); // vacío: se queda el anterior
        paint();
      },
    };
  }

  /* ---------- El panel ---------- */

  function mount(taskId) {
    const rows = new Map(); // id → fila
    let editable = null;
    const canEdit = () => {
      const task = App.task(taskId);
      return Boolean(task) && App.can('task.edit', task);
    };

    const count = el('span');
    const fill = el('span');
    const bar = el('div', { class: 'subtasks-bar', role: 'progressbar', 'aria-label': 'Subtareas completadas' }, fill);
    const progress = el('div', { class: 'subtasks-progress' }, count, bar);
    const list = el('ul', { class: 'subtasks-list' });
    const none = el('p', { class: 'subtasks-none' }, 'Sin subtareas.');
    const box = el('input', {
      type: 'text', placeholder: 'Añadir subtarea…', 'aria-label': 'Añadir subtarea',
      maxlength: MAX_TITLE, enterkeyhint: 'done',
      onpaste: pasteLines,
      onkeydown: (e) => { if (e.key === 'Escape' && !e.isComposing) box.value = ''; },
    });
    const form = el('form', {
      class: 'subtask-new', autocomplete: 'off',
      onsubmit: (e) => {
        e.preventDefault();
        addWritten();
      },
    }, el('label', {}, icon('plus'), box));
    const node = el('div', { class: 'subtasks' }, progress, list, none, form);

    /* Añadir */

    // Una subtarea por línea.
    function add(text) {
      const titles = text.split(/[\r\n]+/).map((line) => oneLine(line).slice(0, MAX_TITLE)).filter(Boolean);
      const added = App.attempt(() => titles.map((title) => Store.addSubtask(taskId, { title })));
      if (!added) return; // lo escrito se queda en el campo
      box.value = '';
      box.scrollIntoView({ block: 'nearest' });
    }

    const addWritten = () => canEdit() && box.value.trim() && add(box.value);

    function pasteLines(e) {
      const pasted = e.clipboardData.getData('text');
      if (!/[\r\n]/.test(pasted.trim())) return;
      e.preventDefault();
      add(box.value.slice(0, box.selectionStart) + pasted + box.value.slice(box.selectionEnd));
    }

    /* Eliminar */

    function removeSubtask(id) {
      save(); // que Deshacer la devuelva entera
      const undo = App.attempt(() => Store.removeSubtask(id));
      if (undo) App.toast('Subtarea eliminada', undo);
    }

    // Si la fila que tenía el foco del teclado desaparece, el foco pasa a la siguiente.
    function redraw(nodes) {
      const focus = document.activeElement;
      const old = [...list.children];
      const at = focus.matches(':focus-visible') ? old.findIndex((n) => n.contains(focus)) : -1;
      Dom.reconcile(list, nodes);
      if (at < 0 || nodes.includes(old[at])) return;
      const next = [...old.slice(at + 1), ...old.slice(0, at).reverse()].find((n) => nodes.includes(n));
      const removing = focus.matches('.subtask-remove') && next?.querySelector('.subtask-remove');
      (removing || next || box).focus();
    }

    /* Dibujo */

    function update() {
      const subtasks = Store.subtasksOf(taskId);
      if (editable !== canEdit()) {
        editable = canEdit();
        rows.clear();
      }

      const ids = new Set(subtasks.map((s) => s.id));
      for (const id of rows.keys()) if (!ids.has(id)) rows.delete(id);
      redraw(subtasks.map((s) => {
        if (!rows.has(s.id)) rows.set(s.id, createRow(editable, removeSubtask));
        const row = rows.get(s.id);
        row.update(s);
        return row.node;
      }));

      const { done, total } = progressOf(taskId);
      count.textContent = bar.ariaValueText = `${done} de ${total}`;
      bar.ariaValueNow = done;
      bar.ariaValueMax = total;
      fill.style.width = `${total && (100 * done) / total}%`;
      progress.hidden = list.hidden = !total;
      none.hidden = editable || total > 0;
      form.hidden = !editable;
    }

    function save() {
      if (canEdit()) rows.forEach((row) => row.save());
    }

    // Lo escrito en «Añadir» y sin confirmar tampoco se pierde al irse.
    window.addEventListener('pagehide', addWritten);
    function destroy() {
      window.removeEventListener('pagehide', addWritten);
      addWritten();
    }

    return { node, update, save, destroy };
  }

  TaskScreen.addPanel({ id: 'subtasks', title: 'Subtareas', order: 10, mount });

  /* ---------- Insignia en la lista ---------- */

  List.addBadge({
    order: 10,
    key(task) {
      const { done, total } = progressOf(task.id);
      return total ? `${done}/${total}` : '';
    },
    render(task) {
      const { done, total } = progressOf(task.id);
      if (!total) return null;
      const label = `Subtareas: ${done} de ${total} completadas`;
      return el('span', { class: 'subtasks-badge', role: 'img', 'aria-label': label, title: label },
        icon('check'), `${done}/${total}`);
    },
  });
})();
