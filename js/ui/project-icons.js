'use strict';
// Los iconos que puede llevar un proyecto. En los datos se guarda su clave: no debe cambiar.
const ProjectIcons = (() => {
  /* ---------- Dibujos ---------- */

  // De línea, en una cuadrícula de 16x16, como los de index.html.
  const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const box = (x, y, w, h) => `M${x + 1} ${y}h${w - 2}a1 1 0 0 1 1 1v${h - 2}a1 1 0 0 1-1 1h${2 - w}a1 1 0 0 1-1-1v${2 - h}a1 1 0 0 1 1-1z`;
  const point = (x, y) => `M${x} ${y}h.01`;

  const ICONS = [
    { key: 'casa', name: 'Casa', path: 'M1.8 7.7L8 2.3l6.2 5.4M3.6 6.4v7.1h8.8V6.4M6.6 13.3v-3.6h2.8v3.6' },
    { key: 'trabajo', name: 'Trabajo', path: `${box(1.8, 5, 12.4, 8.6)}M5.4 5V2.6h5.2V5M1.8 9.2h12.4` },
    { key: 'estudios', name: 'Estudios', path: 'M1.3 6.2L8 3l6.7 3.2L8 9.4zM4.1 7.8v3.6c2 2 5.8 2 7.8 0V7.8' },
    { key: 'compras', name: 'Compras', path: `M1.3 2.3h2l1.9 7.9h7l1.9-5.9H3.8${circle(6, 13, 0.4)}${circle(11.4, 13, 0.4)}` },
    { key: 'dinero', name: 'Dinero', path: `${box(1.3, 3.7, 13.4, 8.6)}${circle(8, 8, 1.9)}${point(4, 8)}${point(12, 8)}` },
    { key: 'salud', name: 'Salud', path: 'M6.1 2.1h3.8v4h4v3.8h-4v4H6.1v-4h-4V6.1h4z' },
    { key: 'deporte', name: 'Deporte', path: 'M4.4 3.8v8.4M11.6 3.8v8.4M4.4 8h7.2M1.6 6.2v3.6M14.4 6.2v3.6' },
    { key: 'viaje', name: 'Viaje', path: 'M8 1.4c.7 0 1.2.8 1.2 1.8v3l5.3 3.3v1.4L9.2 9.4v3l1.7 1.2v1L8 13.9l-2.9.7v-1l1.7-1.2v-3l-5.3 1.5V9.5l5.3-3.3v-3c0-1 .5-1.8 1.2-1.8z' },
    { key: 'coche', name: 'Coche', path: `M2.6 11.4H1.4V8.6l2.5-.9 1.9-3.6h4.5l2.2 3.6 2.1.8v2.9h-1.1M6.2 11.4h3.4M4 7.7h8.3${circle(4.4, 11.6, 1.5)}${circle(11.4, 11.6, 1.5)}` },
    { key: 'comida', name: 'Comida', path: 'M4.6 1.8v12.4M2.4 1.8v3.1a2.2 2.2 0 0 0 4.4 0V1.8M11.2 14.2V1.8c1.9.8 2.6 3.2 2.6 7h-2.6' },
    { key: 'cafe', name: 'Café', path: 'M2 6.2h8.8v4.2a3.2 3.2 0 0 1-3.2 3.2H5.2A3.2 3.2 0 0 1 2 10.4zM10.8 7.2h1.3a1.9 1.9 0 0 1 0 3.8h-1.3M4.8 1.8v1.9M8 1.8v1.9' },
    { key: 'familia', name: 'Familia', path: `${circle(5.3, 5, 2.3)}M1.3 13.6c0-2.7 1.6-4 4-4s4 1.3 4 4M10.3 2.9a2.1 2.1 0 0 1 0 4.1M11.6 9.9c2 .3 3.1 1.6 3.1 3.7` },
    { key: 'mascota', name: 'Mascota', path: `M8 8.4c1.9 0 3.5 1.8 3.5 3.5 0 1.1-.8 1.7-1.7 1.7-.7 0-1.1-.4-1.8-.4s-1.1.4-1.8.4c-.9 0-1.7-.6-1.7-1.7 0-1.7 1.6-3.5 3.5-3.5z${circle(2.7, 7.6, 0.55)}${circle(5.9, 4, 0.55)}${circle(10.1, 4, 0.55)}${circle(13.3, 7.6, 0.55)}` },
    { key: 'planta', name: 'Planta', path: 'M8 10V6.8M8 7.4C4.6 7.4 2.7 5.6 2.7 2.4 6 2.4 8 4.2 8 7.4zM8.3 5.2c.8-1.4 2.4-2.1 4.9-2.1 0 2.9-1.7 4.3-4.9 4.3M4.2 10h7.6l-1 3.9H5.2z' },
    { key: 'musica', name: 'Música', path: `M6 12.2V3.4l7.6-1.6v8.8M6 6.4l7.6-1.6${circle(4.1, 12.2, 1.9)}${circle(11.7, 10.6, 1.9)}` },
    { key: 'cine', name: 'Cine', path: `${box(1.8, 2.6, 12.4, 11)}M1.8 6.6h12.4M6.2 2.6l-1.6 4M10.9 2.6l-1.6 4` },
    { key: 'libro', name: 'Libro', path: 'M8 4.1C6.4 2.9 4.2 2.5 1.5 2.6v9.8c2.7-.1 4.9.2 6.5 1.4 1.6-1.2 3.8-1.5 6.5-1.4V2.6C11.8 2.5 9.6 2.9 8 4.1zM8 4.1v9.5' },
    { key: 'foto', name: 'Foto', path: `M1.7 5h2.9l1.3-2h4.2l1.3 2h2.9v8.3H1.7z${circle(8, 8.9, 2.3)}` },
    { key: 'codigo', name: 'Código', path: 'M4.7 4.4L1.3 8l3.4 3.6M11.3 4.4L14.7 8l-3.4 3.6M9.3 2.6L6.7 13.4' },
    { key: 'herramientas', name: 'Herramientas', path: 'M10.9 2.1a3.9 3.9 0 0 0-4.8 5.1l-4 4a1.9 1.9 0 0 0 2.7 2.7l4-4a3.9 3.9 0 0 0 5.1-4.8L11.4 7.6 8.4 4.6z' },
    { key: 'regalo', name: 'Regalo', path: 'M1.8 5.4h12.4v2.8H1.8zM3.2 8.2v5.7h9.6V8.2M8 5.4v8.5M8 5.4C5.8 5.4 4.3 4.8 4.3 3.5 4.3 1.8 7.3 1.5 8 5.4c.7-3.9 3.7-3.6 3.7-1.9C11.7 4.8 10.2 5.4 8 5.4z' },
    { key: 'calendario', name: 'Calendario', path: `${box(1.8, 3.2, 12.4, 10.6)}M1.8 7h12.4M5.2 1.5v3M10.8 1.5v3` },
    { key: 'correo', name: 'Correo', path: `${box(1.5, 3.3, 13, 9.6)}M2 4.5l6 4.7 6-4.7` },
    { key: 'telefono', name: 'Teléfono', path: 'M5.5 2H3.5c-.9 0-1.5.7-1.4 1.6.5 5.4 4.9 9.8 10.3 10.3.9.1 1.6-.5 1.6-1.4v-2l-3.2-1.3-1.5 1.6C7.5 9.9 6.1 8.5 5.2 6.7l1.6-1.5z' },
    { key: 'idea', name: 'Idea', path: 'M5.7 10.2C4.2 9.4 3.3 8 3.3 6.2a4.7 4.7 0 0 1 9.4 0c0 1.8-.9 3.2-2.4 4v1.2H5.7zM6.3 14.2h3.4' },
    { key: 'objetivo', name: 'Objetivo', path: `${circle(8, 8, 6.5)}${circle(8, 8, 3.1)}${point(8, 8)}` },
    { key: 'cohete', name: 'Cohete', path: `M8 1.3c2.3 1.7 3.3 3.8 3.3 6.4l-.8 3.4h-5l-.8-3.4c0-2.6 1-4.7 3.3-6.4zM4.8 8.3l-2.5 2.2v2.7l3.2-2.1M11.2 8.3l2.5 2.2v2.7l-3.2-2.1M8 13.2v1.5${point(8, 6.2)}` },
    { key: 'corazon', name: 'Corazón', path: 'M8 13.7C3.9 10.9 1.7 8.5 1.7 5.9c0-2 1.5-3.4 3.3-3.4 1.3 0 2.4.7 3 1.9.6-1.2 1.7-1.9 3-1.9 1.8 0 3.3 1.4 3.3 3.4 0 2.6-2.2 5-6.3 7.8z' },
    { key: 'estrella', name: 'Estrella', path: 'M8 1.6l2 4.2 4.5.6-3.3 3.1.9 4.5L8 11.8 3.9 14l.9-4.5-3.3-3.1 4.5-.6z' },
    { key: 'carpeta', name: 'Carpeta', path: 'M1.5 12.3V3.7a1 1 0 0 1 1-1h3.4l1.7 2.2h5.9a1 1 0 0 1 1 1v6.4a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z' },
  ];
  const keys = new Set(ICONS.map((i) => i.key));

  /* ---------- Símbolos ---------- */

  const SVG = 'http://www.w3.org/2000/svg';
  const symbolId = (key) => `project-${key}`; // con prefijo propio: los de index.html son i-…

  function svgNode(tag, attrs, ...kids) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  }

  document.body.prepend(svgNode('svg', { hidden: '' }, ...ICONS.map(({ key, path }) =>
    svgNode('symbol', { id: `i-${symbolId(key)}`, viewBox: '0 0 16 16' }, svgNode('path', { d: path })))));

  return {
    all: ICONS.map(({ key, name }) => ({ key, name })),
    has: (key) => keys.has(key),
    icon: (key) => Dom.icon(symbolId(key)),
  };
})();
