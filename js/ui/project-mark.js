'use strict';
// Cómo se identifica un proyecto a simple vista, en cualquier sitio donde aparezca: su icono, o un punto
// si no tiene (o es de una versión con más iconos), en su color. Va siempre junto al nombre, así que es
// solo decoración para un lector de pantalla.
const ProjectMark = (() => {
  const mark = ({ color, icon }) =>
    Dom.el('span', { class: 'project-mark', 'data-color': color },
      ProjectIcons.has(icon) ? ProjectIcons.icon(icon) : Dom.dot(color));

  return { mark };
})();
