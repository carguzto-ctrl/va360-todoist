'use strict';
// Quién puede ver y hacer qué. Lógica pura: recibe el usuario (o null) y el estado.
// Sin ningún usuario creado todo está permitido; con usuarios y sin sesión, nada.
const Permissions = (() => {
  const isAdmin = (user) => user.role === 'admin';
  const canWork = (user) => user.role !== 'guest'; // un invitado mira y comenta

  function seesProject(user, project, state) {
    if (!project) return false;
    if (isAdmin(user) || project.ownerId === user.id) return true;
    const id = Model.membershipId(project.id, user.id);
    return state.memberships.some((m) => m.id === id);
  }
  const projectOf = (projectId, state) => state.projects.find((p) => p.id === projectId);

  // Una tarea de un proyecto la ve quien vea el proyecto; una suelta, quien la creó y quien la tiene asignada.
  function seesTask(user, task, state) {
    if (!task) return false;
    if (isAdmin(user)) return true;
    if (task.projectId) return seesProject(user, projectOf(task.projectId, state), state);
    return task.creatorId === user.id || task.assigneeId === user.id;
  }
  const seesComment = (user, comment, state) =>
    Boolean(comment) && seesTask(user, state.tasks.find((t) => t.id === comment.taskId), state);

  /* ---------- Acciones ---------- */

  const worksOn = (user, task, state) => canWork(user) && seesTask(user, task, state);
  const runsProject = (user, project) =>
    Boolean(project) && (isAdmin(user) || (canWork(user) && project.ownerId === user.id));
  const isAuthor = (user, comment, state) => seesComment(user, comment, state) && comment.authorId === user.id;

  // La lista completa. Se comprueban con can(user, acción, sobre qué, state).
  // label completa la frase «No tienes permiso para…».
  const ACTIONS = {
    // Sobre una tarea. Subtareas y adjuntos son parte de ella: se rigen por 'task.edit' y 'task.view'.
    'task.view': { label: 'ver esta tarea', rule: seesTask },
    'task.edit': { label: 'cambiar esta tarea', rule: worksOn },
    'task.assign': { label: 'asignar esta tarea', rule: worksOn },
    'task.delete': { label: 'eliminar esta tarea', rule: worksOn },
    // Sobre los datos de la tarea nueva: solo importa su projectId (sin él, va sin proyecto).
    'task.create': {
      label: 'crear tareas aquí',
      rule: (user, data, state) =>
        canWork(user) && (!data?.projectId || seesProject(user, projectOf(data.projectId, state), state)),
    },
    // Sobre la tarea que se comenta.
    'comment.create': { label: 'comentar esta tarea', rule: seesTask },
    // Sobre un comentario.
    'comment.edit': { label: 'editar este comentario', rule: isAuthor },
    'comment.delete': {
      label: 'eliminar este comentario',
      rule: (user, comment, state) => Boolean(comment) && (isAdmin(user) || isAuthor(user, comment, state)),
    },
    // Sobre un proyecto.
    'project.view': { label: 'ver este proyecto', rule: seesProject },
    'project.edit': { label: 'editar este proyecto', rule: runsProject },
    'project.members': { label: 'decidir quién ve este proyecto', rule: runsProject },
    'project.delete': { label: 'eliminar este proyecto', rule: runsProject },
    // Sobre nada en concreto.
    'project.create': { label: 'crear proyectos', rule: canWork },
    'user.manage': { label: 'gestionar usuarios', rule: isAdmin },
    'data.export': { label: 'exportar copias', rule: isAdmin },
    'data.import': { label: 'importar copias', rule: isAdmin },
  };

  function actionOf(action) {
    if (!Object.hasOwn(ACTIONS, action)) throw new Error(`Acción desconocida: ${action}`);
    return ACTIONS[action];
  }

  function can(user, action, subject, state) {
    const { rule } = actionOf(action);
    if (!state.users.length) return true;
    return Boolean(user?.active) && rule(user, subject, state);
  }

  // Mensaje para el usuario cuando no puede.
  const denial = (action) => `No tienes permiso para ${actionOf(action).label}.`;

  // ¿Se le puede asignar una tarea de ese proyecto (null = sin proyecto)?
  const assignable = (user, projectId, state) =>
    Boolean(user?.active) && canWork(user) &&
    (!projectId || seesProject(user, projectOf(projectId, state), state));

  /* ---------- Lo que ve cada uno ---------- */

  // Estado con solo lo que el usuario puede ver. Los registros son los mismos objetos.
  function visible(user, state) {
    if (!state.users.length) return state;
    // Sin sesión solo se ve lo necesario para entrar: entre quiénes elegir.
    if (!user?.active) return { ...Model.empty(), users: state.users.filter((u) => u.active) };
    if (isAdmin(user)) return state;

    const projects = state.projects.filter((p) => seesProject(user, p, state));
    const projectIds = new Set(projects.map((p) => p.id));
    const tasks = state.tasks.filter((t) =>
      t.projectId ? projectIds.has(t.projectId) : seesTask(user, t, state));
    const taskIds = new Set(tasks.map((t) => t.id));
    const ofTask = (x) => taskIds.has(x.taskId);
    return {
      users: state.users, // nombres de autores y personas asignadas
      projects,
      memberships: state.memberships.filter((m) => projectIds.has(m.projectId)),
      tasks,
      subtasks: state.subtasks.filter(ofTask),
      comments: state.comments.filter(ofTask),
      attachments: state.attachments.filter(ofTask),
    };
  }

  return { ACTIONS: Object.keys(ACTIONS), can, denial, assignable, visible };
})();
