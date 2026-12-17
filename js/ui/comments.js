'use strict';
// Comentarios de una tarea: el panel de su pantalla y la cuenta en la fila de la lista.
(() => {
  const { el, icon, plural, reconcile } = Dom;

  /* ---------- Cuándo ---------- */

  const MINUTE = 60000;
  const format = (options) => {
    const formatter = new Intl.DateTimeFormat('es', options);
    return (ms) => formatter.format(ms);
  };
  const clock = format({ hour: 'numeric', minute: '2-digit' });
  const dayMonth = format({ day: 'numeric', month: 'short' });
  const dayMonthYear = format({ day: 'numeric', month: 'short', year: 'numeric' });
  const fullDate = format({ dateStyle: 'full', timeStyle: 'short' });

  // Para <time datetime>: fecha y hora locales, «AAAA-MM-DDTHH:MM».
  function localStamp(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // «hace 5 min», «ayer a las 18:30», «3 dic»…
  function ago(ms, now = Date.now()) {
    const minutes = Math.floor((now - ms) / MINUTE);
    if (minutes === 0 || minutes === -1) return 'ahora mismo'; // -1: relojes que no van a la par
    if (minutes > 0 && minutes < 60) return `hace ${minutes} min`;
    const midnight = (time) => new Date(time).setHours(0, 0, 0, 0);
    const days = Math.round((midnight(now) - midnight(ms)) / 864e5); // Math.round: cambios de horario
    const at = `${new Date(ms).getHours() === 1 ? 'a la' : 'a las'} ${clock(ms)}`;
    if (days === 0) return `hoy ${at}`;
    if (days === 1) return `ayer ${at}`;
    const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
    return sameYear ? dayMonth(ms) : dayMonthYear(ms);
  }

  /* ---------- Texto con enlaces ---------- */

  const URL_RE = /https?:\/\/[^\s<>"«»“”]+/giu;
  const WORD_CHAR = /[\p{L}\p{N}]/u; // «xhttp://…» no es un enlace

  // Sin la puntuación que cierra la frase: «(mira https://a.es/b).» enlaza https://a.es/b.
  function trimUrl(url) {
    const count = (char) => url.split(char).length - 1;
    let unopened = count(')') - count('('); // los paréntesis que se abren dentro son de la dirección
    let end = url.length;
    for (; end > 0; end--) {
      const last = url[end - 1];
      if (last === ')' && unopened > 0) unopened--;
      else if (!/[.,;:!?'’…\]}*]/.test(last)) break;
    }
    return url.slice(0, end);
  }

  function isUrl(text) {
    try {
      return Boolean(new URL(text));
    } catch {
      return false;
    }
  }

  // Trozos de texto y enlaces, como nodos: el texto es de los usuarios y nunca se interpreta como HTML.
  function withLinks(text) {
    const parts = [];
    let from = 0;
    for (const match of text.matchAll(URL_RE)) {
      if (WORD_CHAR.test(text[match.index - 1] ?? '')) continue;
      const url = trimUrl(match[0]);
      if (!isUrl(url)) continue;
      parts.push(
        text.slice(from, match.index),
        el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url));
      from = match.index + url.length;
    }
    return [...parts, text.slice(from)];
  }

  /* ---------- Piezas ---------- */

  // Devuelve cómo poner un valor en `node`, que solo se rehace si el valor es otro.
  function slot(node, build) {
    let shown;
    return (value) => {
      const key = JSON.stringify(value);
      if (key === shown) return;
      shown = key;
      node.replaceChildren(...build(value));
    };
  }

  const FACE = 28;
  const nobody = () => el('span', { class: 'avatar', 'aria-hidden': 'true', style: `--size: ${FACE}px` }, '?');
  // El nombre va escrito al lado: el lector de pantalla no tiene que oírlo dos veces.
  function face(user) {
    if (!user) return [nobody()];
    const node = Dom.avatar(user, { size: FACE });
    node.removeAttribute('role');
    node.setAttribute('aria-hidden', 'true');
    return [node];
  }
  const nameOf = (user) => user?.name ?? 'Sin autor';
  const author = (comment) => Store.user(comment.authorId) ?? null;

  // Lo escrito y aún sin guardar, mientras la página siga abierta. La clave lleva el usuario: lo de uno no lo ve otro.
  const drafts = new Map();
  const draftKey = (...parts) => JSON.stringify(parts);

  // Formulario para escribir un comentario. save(text) devuelve algo falso si no se pudo, y no se pierde lo escrito.
  function writer({ key, label, placeholder, action, save, saved, cancel }) {
    const box = el('textarea', { rows: '1', 'aria-label': label, placeholder });
    const send = el('button', { type: 'submit', class: 'primary', title: 'Atajo: Ctrl+Enter' }, action);
    const node = el('form', { class: 'comment-form' }, box,
      el('div', { class: 'comment-form-foot' },
        cancel && el('button', { type: 'button', class: 'ghost', onclick: cancel }, 'Cancelar'), send));

    const fill = () => {
      box.value = drafts.get(key) ?? '';
      send.disabled = !box.value.trim();
    };
    fill();

    box.addEventListener('input', () => {
      drafts.set(key, box.value);
      send.disabled = !box.value.trim();
    });
    node.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!box.value.trim() || !save(box.value)) return;
      drafts.delete(key);
      fill();
      saved();
    });
    node.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target === box) {
        e.preventDefault();
        node.requestSubmit();
      } else if (e.key === 'Escape' && cancel) {
        e.preventDefault(); // en el resto de la pantalla, Escape vuelve a la lista
        cancel();
      }
    });
    return { node, box };
  }

  /* ---------- Un comentario ---------- */

  // Su nodo no se rehace: update(comment) cambia solo lo que haga falta.
  function createItem(id, me) {
    const key = draftKey(me, 'comment', id);
    let comment;
    let form = null; // mientras se edita

    const faceBox = el('div');
    const name = el('span', { class: 'comment-author' });
    const time = el('time');
    const edited = el('span', {}, 'editado');
    const text = el('p', { class: 'comment-text' });
    const edit = el('button', {
      type: 'button', class: 'icon-btn', 'aria-label': 'Editar comentario', title: 'Editar', onclick: startEditing,
    }, icon('pencil'));
    const remove = el('button', {
      type: 'button', class: 'icon-btn', 'aria-label': 'Eliminar comentario', title: 'Eliminar', onclick: removeIt,
    }, icon('x'));
    const actions = el('div', { class: 'comment-actions' }, edit, remove);
    const body = el('div', { class: 'comment-body' },
      el('div', { class: 'comment-head' }, el('div', { class: 'comment-meta' }, name, time, edited), actions),
      text);
    const node = el('li', { class: 'comment', tabindex: '-1' }, faceBox, body);

    const setFace = slot(faceBox, face);
    const setName = slot(name, (value) => [value]);
    const setTime = slot(time, (value) => [value]);
    const setText = slot(text, withLinks);

    function update(next) {
      comment = next;
      const user = author(comment);
      setFace(user);
      setName(nameOf(user));
      setTime(ago(comment.created));
      time.dateTime = localStamp(comment.created);
      time.title = fullDate(comment.created);
      edited.hidden = !comment.edited;
      if (comment.edited) edited.title = fullDate(comment.edited);
      setText(comment.text);

      const editable = App.can('comment.edit', comment);
      edit.hidden = !editable;
      remove.hidden = !App.can('comment.delete', comment);
      showForm(editable && drafts.has(key));
    }

    // Se está editando mientras haya un borrador: así sigue abierto al salir de la tarea y volver.
    function showForm(editing) {
      if (editing === Boolean(form)) return;
      form?.node.remove();
      form = editing ? writer({
        key, label: 'Editar comentario', action: 'Guardar',
        save: (value) => App.change(() => Store.updateComment(id, value)),
        saved: stopEditing, cancel: stopEditing,
      }) : null;
      if (form) body.append(form.node);
      text.hidden = actions.hidden = editing;
    }

    function startEditing() {
      drafts.set(key, comment.text);
      update(comment);
      if (!form) return; // ya no se puede editar (p. ej. cambió el usuario en otra pestaña)
      form.box.focus();
      form.box.setSelectionRange(form.box.value.length, form.box.value.length);
    }

    function stopEditing() {
      drafts.delete(key);
      update(comment);
      edit.focus();
    }

    function removeIt() {
      if (!Store.commentsOf(comment.taskId).some((c) => c.id === id)) return; // ya lo borró otra pestaña
      const undo = App.attempt(() => Store.removeComment(id));
      if (!undo) return;
      App.toast('Comentario eliminado', () => {
        undo();
        node.focus();
      });
    }

    return { node, update };
  }

  /* ---------- Los comentarios de una tarea, para un usuario ---------- */

  function createThread(taskId, me) {
    const items = new Map(); // id → los que se han dibujado alguna vez
    const since = Date.now(); // solo se anuncia lo escrito después de abrir
    let started = false;
    let sending = false; // lo que llega mientras se guarda el comentario propio es ese comentario

    const list = el('ol', { class: 'comment-list', role: 'list', 'aria-labelledby': 'panel-comments' });
    const empty = el('p', { class: 'comment-empty' }, 'Todavía no hay comentarios.');
    const live = el('p', { class: 'comment-live', role: 'status' });
    const faceBox = el('div');
    const setFace = slot(faceBox, face);
    const { node: form, box } = writer({
      key: draftKey(me, 'task', taskId), label: 'Nuevo comentario', placeholder: 'Escribe un comentario…', action: 'Comentar',
      save(value) {
        sending = true;
        try {
          return App.attempt(() => Store.addComment(taskId, value));
        } finally {
          sending = false;
        }
      },
      saved() {
        box.focus();
        form.scrollIntoView({ block: 'nearest' }); // el comentario nuevo lo empuja hacia abajo
      },
    });
    const composer = el('div', { class: 'comment-new' }, faceBox, form);

    // Los que solo se ven ahora (p. ej. al dar acceso al proyecto) no son nuevos.
    function announce(added) {
      const fresh = added.filter((c) => c.created >= since);
      if (!started || !fresh.length) return;
      let message;
      if (fresh.length > 1) message = `${fresh.length} comentarios nuevos`;
      else if (sending) message = 'Comentario añadido';
      else message = `Nuevo comentario de ${nameOf(author(fresh[0]))}`;
      // Un nodo nuevo cada vez: con el mismo texto que antes, el lector de pantalla no diría nada.
      live.replaceChildren(el('span', {}, message));
    }

    function item(comment) {
      if (!items.has(comment.id)) items.set(comment.id, createItem(comment.id, me));
      const one = items.get(comment.id);
      one.update(comment);
      return one.node;
    }

    // A dónde va el foco si desaparece lo que lo tenía: a la caja si se puede escribir, si no a la pantalla.
    const focus = () => (composer.hidden ? Dom.$('#task-screen') : box).focus({ preventScroll: true });

    // Si desaparece el comentario que tenía el foco, pasa al siguiente.
    function showList(nodes) {
      const before = [...list.children];
      const at = before.findIndex((n) => n.contains(document.activeElement));
      reconcile(list, nodes);
      if (at < 0 || before[at].isConnected) return;
      const left = (n) => n.isConnected;
      const next = before.slice(at).find(left) || before.slice(0, at).findLast(left);
      if (next) next.focus();
      else focus();
    }

    function update() {
      const comments = Store.commentsOf(taskId);
      announce(comments.filter((c) => !items.has(c.id)));
      showList(comments.map(item));
      empty.hidden = comments.length > 0;
      composer.hidden = !App.can('comment.create', App.task(taskId));
      faceBox.hidden = !Session.user;
      setFace(Session.user);
      started = true;
    }

    return { me, nodes: [list, empty, composer, live], update, focus };
  }

  /* ---------- Panel de la tarea ---------- */

  TaskScreen.addPanel({
    id: 'comments',
    title: 'Comentarios',
    order: 30,
    mount(taskId) {
      const node = el('div', { class: 'comments' });
      let thread = null;

      function update() {
        const me = Session.user?.id ?? null;
        // En otra pestaña entró otra persona: se empieza de nuevo, para que no vea nada a medio escribir.
        if (thread?.me !== me) {
          const hadFocus = node.contains(document.activeElement);
          thread = createThread(taskId, me);
          node.replaceChildren(...thread.nodes);
          thread.update();
          if (hadFocus) thread.focus();
          return;
        }
        thread.update();
      }

      const timer = setInterval(update, MINUTE / 2); // «hace 5 min»
      return { node, update, destroy: () => clearInterval(timer) };
    },
  });

  /* ---------- Insignia de la fila ---------- */

  List.addBadge({
    order: 30,
    key: (task) => String(Store.commentsOf(task.id).length),
    render(task) {
      const count = Store.commentsOf(task.id).length;
      if (!count) return null;
      const label = plural(count, 'comentario', 'comentarios');
      return el('span', { class: 'comment-count', role: 'img', 'aria-label': label, title: label },
        icon('comment'), String(count));
    },
  });
})();
