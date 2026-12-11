'use strict';
// Cómo se identifica un proyecto a simple vista, en cualquier sitio donde aparezca.
const ProjectMark = (() => {
  const mark = (project) => Dom.dot(project.color);

  return { mark };
})();
