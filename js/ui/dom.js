'use strict';
// Piezas para construir la página: elementos, iconos, muestras de color y avatares. No conoce los datos.
const Dom = (() => {
  const $ = (sel) => document.querySelector(sel);

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.filter(Boolean));
    return node;
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name, cls = 'i') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
  }
  const dot = (color) => el('span', { class: 'dot', 'data-color': color });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Deja en `parent` exactamente `nodes`, moviendo lo mínimo (conserva foco y scroll).
  function reconcile(parent, nodes) {
    const keep = new Set(nodes);
    for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
    let cursor = parent.firstElementChild;
    for (const node of nodes) {
      if (node === cursor) cursor = cursor.nextElementSibling;
      else parent.insertBefore(node, cursor);
    }
  }

  /* ---------- Muestras de color ---------- */

  let swatchCount = 0;
  // auto: texto de la opción "sin color propio"; si falta, hay que elegir un color.
  function swatches(box, { auto, onchange } = {}) {
    const name = `color-${++swatchCount}`;
    const option = (key, label) =>
      el('label', { class: key ? 'swatch' : 'swatch auto', 'data-color': key || null, title: label },
        el('input', { type: 'radio', name, value: key, 'aria-label': label }), el('span'));
    box.replaceChildren(
      ...(auto ? [option('', auto)] : []),
      ...Core.COLORS.map((c) => option(c.key, c.name))
    );
    const control = {
      get value() { return box.querySelector('input:checked')?.value || null; },
      set value(key) { box.querySelector(`input[value="${key || ''}"]`).checked = true; },
    };
    if (onchange) box.addEventListener('change', () => onchange(control.value));
    return control;
  }

  /* ---------- Avatares ---------- */

  // «Ana María López» → «AM»: la primera letra de las dos primeras palabras.
  const initials = (name) =>
    name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0] || '').join('').toUpperCase() || '?';

  // user: { name, color, active }. size: diámetro en píxeles.
  function avatar(user, { size = 24 } = {}) {
    const label = user.active === false ? `${user.name} (inactivo)` : user.name;
    return el('span', {
      class: user.active === false ? 'avatar inactive' : 'avatar',
      'data-color': user.color, role: 'img', 'aria-label': label, title: label, style: `--size: ${size}px`,
    }, initials(user.name));
  }

  /* ---------- Clics ---------- */

  // Redibujar con el botón del ratón pulsado quita de la página lo que se está pulsando, y el clic se pierde.
  // Lo que redibuja sin que se pulse nada (guardar al salir de un campo) espera aquí a que se suelte.
  let pressed = false;
  let waiting = [];
  function afterPress(fn) {
    if (pressed) waiting.push(fn);
    else fn();
  }

  function release() {
    if (!pressed) return;
    pressed = false;
    const fns = waiting;
    waiting = [];
    setTimeout(() => fns.forEach((fn) => fn())); // después del clic
  }
  // Con el dedo, el foco cambia en el mousedown que llega tras el pointerup: por eso se miran los dos.
  for (const type of ['pointerdown', 'mousedown']) document.addEventListener(type, () => { pressed = true; }, true);
  for (const type of ['pointerup', 'pointercancel', 'mouseup']) document.addEventListener(type, release, true);
  // Al soltar una barra de desplazamiento o un desplegable puede no llegar ninguno de esos avisos.
  document.addEventListener('pointermove', (e) => e.buttons || release(), true);
  document.addEventListener('keydown', release, true);

  return { $, el, icon, dot, plural, reconcile, swatches, avatar, afterPress };
})();
