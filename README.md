# Al día · va360-todoist

Una lista de tareas rápida para trabajar en equipo, organizada por proyectos, colores y fechas límite.

> 🎓 **Este proyecto es una clase de mi curso de Claude Code.** La app se construyó conversando con [Claude Code](https://claude.com/claude-code): primero se le pidió una aplicación de tareas «sencilla, pero organizable» y muy rápida en la web; después, que sirviera para un equipo. Para esa segunda parte, Claude Code repartió el trabajo entre varios agentes en paralelo y luego unió y probó el resultado. Este repositorio es lo que salió.

## Pruébala

No hay que instalar nada:

1. Descarga el proyecto con el botón verde **Code → Download ZIP** y descomprímelo.
2. Abre `index.html` con doble clic.
3. Escribe tu nombre: serás la primera persona del equipo, con rol Admin.

## Qué hace

- **Todo en una línea:** escribe `Pintar la valla el viernes #Obra @Luis !` y crea la tarea con su fecha, su proyecto, la persona asignada y marcada como importante.
- **Proyectos con color e icono**, y en cada uno decides quién lo ve.
- **Equipo con roles:** Admin, Miembro e Invitado. Se entra eligiendo el perfil, sin contraseña.
- **Cada tarea tiene su pantalla**, con subtareas, comentarios, archivos adjuntos (imágenes con miniatura) y la persona asignada.
- **Vista de dos semanas:** una franja muestra cuántas tareas hay cada día. Arrastra una tarea a otro día para cambiarle la fecha.
- **Orden a tu gusto:** vistas Hoy y Asignadas a mí; agrupa por fecha, proyecto o color, filtra y busca.
- **Deshacer** al completar, mover o eliminar.
- **Modo oscuro** y diseño adaptado al móvil.

Atajos de teclado: `N` para una tarea nueva y `/` para buscar.

### Quién puede hacer qué

| | Admin | Miembro | Invitado |
|---|---|---|---|
| Ver proyectos | Todos | Los suyos | Los suyos |
| Crear y editar tareas, subtareas y adjuntos | Sí | Sí | No |
| Comentar | Sí | Sí | Sí |
| Crear proyectos | Sí | Sí | No |
| Editar un proyecto y decidir quién lo ve | Todos | Los que creó | No |
| Gestionar el equipo y hacer copias | Sí | No | No |

## Dónde se guardan las tareas

Solo en tu navegador: no hay servidor. Eso tiene dos consecuencias:

- **El equipo comparte un mismo navegador.** Para usarla desde varios ordenadores hará falta una base de datos; el código ya está preparado para añadirla.
- **Los permisos ordenan lo que ve cada persona, pero no son seguridad**: quien use ese navegador puede leer todos los datos.

Si borras los datos del navegador, se pierden, así que usa **Exportar copia** de vez en cuando. La copia incluye los adjuntos.

## Cómo está hecha

HTML, CSS y JavaScript nativos, sin frameworks ni dependencias.

| Carpeta o archivo | Qué contiene |
|---|---|
| `index.html`, `styles.css`, `css/` | La página y su diseño, en claro y oscuro |
| `js/core.js` | Fechas, filtros y lectura de lo que escribes |
| `js/data/` | Forma de los datos, permisos y guardado |
| `js/store.js` | La única puerta para cambiar datos |
| `js/ui/` | Cada pantalla y pieza de la interfaz |
| `tests/` | Pruebas automáticas: abre `tests/index.html` con doble clic |
| `CLAUDE.md` | Las instrucciones que Claude Code lee para trabajar en el proyecto |
