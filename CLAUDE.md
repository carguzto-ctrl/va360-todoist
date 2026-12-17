# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

**Al día**: lista de tareas en equipo, con proyectos, colores, fechas límite, personas asignadas, subtareas, comentarios y adjuntos. HTML, CSS y JavaScript nativos, sin dependencias, sin compilación y sin servidor: los datos viven en el navegador. La interfaz, los comentarios y los commits (Conventional Commits) van en español.

## Comandos

No hay build ni lint. La app se abre con doble clic en `index.html`. El ordenador de desarrollo no tiene Node ni Python; las herramientas son Edge y PowerShell.

```bash
# Pruebas unitarias (tests/*.test.js): todas, o las que contengan un texto en su nombre
powershell -ExecutionPolicy Bypass -File tests/run.ps1
powershell -ExecutionPolicy Bypass -File tests/run.ps1 -Solo "Store: crear"
```

`tests/index.html` también se abre con doble clic (admite `?solo=texto`); usa su propio prefijo de almacenamiento y no toca los datos reales. Para añadir un archivo de pruebas, se añade a la lista de scripts de `tests/index.html`.

Para probar la interfaz se copia la app fuera del repo, se crea un `test.html` (index.html con un script propio que hace clics y deja el resultado en el DOM) y se abre en Edge sin ventana (Git Bash):

```bash
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
"$EDGE" --headless=new --user-data-dir="$COPIA/perfil" --virtual-time-budget=8000 --dump-dom "file:///$COPIA/test.html"
"$EDGE" --headless=new --user-data-dir="$COPIA/perfil" --virtual-time-budget=2000 --window-size=1200,850 --screenshot="$COPIA/captura.png" "file:///$COPIA/index.html"
```

- **Con `--virtual-time-budget`, IndexedDB no avanza** (adjuntos) y `performance.now()` se congela. Para eso hay que controlar Edge por su puerto de depuración, como hace `tests/run.ps1`; su código sirve de base para pruebas de interfaz que recargan la página o usan adjuntos.
- El almacenamiento persiste en el perfil (`--user-data-dir`): bórralo entre ejecuciones.
- La ventana sin cabeza no baja de unos 500 px: para ver el móvil, carga la página en un `<iframe>` de 390 px.

## Arquitectura

```
Interfaz (js/ui/*, app.js)  →  Store (estado + permisos)  →  Repository (datos, localStorage)
                                                          →  Files (adjuntos, IndexedDB)
```

Todo son **scripts clásicos que se comunican por globales**, cargados en el orden de `index.html`. **No son módulos ES a propósito**: `import` no funciona con `file://` y rompería el doble clic. Un archivo nuevo se añade en su sitio de esa lista; si es de datos, también en `tests/index.html`.

| Capa | Archivos | Qué hace |
|---|---|---|
| Lógica pura | `js/core.js`, `js/data/model.js`, `js/data/permissions.js` | Fechas y entrada rápida; forma de los datos, validación (`Model.clean`) y migración v1→v2; quién puede qué |
| Guardado | `js/data/repository.js`, `js/data/files.js`, `js/session.js` | Leer y escribir datos, archivos y quién ha entrado |
| Estado | `js/store.js` | Única puerta para cambiar datos. Comprueba permisos y lanza `Error` con el mensaje para el usuario |
| Interfaz | `js/ui/*.js`, `js/app.js` | Pantallas y piezas; `app.js` arranca cuando `Store.ready` se resuelve |

Poner una base de datos de verdad será escribir otro `Repository` y otro `Files` con la misma interfaz (está descrita al principio de cada archivo), sin tocar la interfaz.

### Datos

- `aldia:v2` en `localStorage`: colecciones planas con claves ajenas, como futuras tablas (`users`, `projects`, `memberships`, `tasks`, `subtasks`, `comments`, `attachments`). El contenido de los adjuntos va aparte, en la base IndexedDB `aldia-archivos`.
- `aldia:v1` es la primera versión: se migra al leerla y **nunca se modifica**. También se guardan `aldia:sesion` y `aldia:ui`.
- **Sin ningún usuario, todo está permitido** y la app funciona como una lista personal. Al crear el primero (Admin) se activan los permisos.
- **Los permisos ordenan lo que se ve, pero no son seguridad**: quien use el navegador puede leer los datos. La protección real llegará con un servidor.

### Reglas que no se ven leyendo un solo archivo

- **El estado es inmutable** y solo cambia en `apply()` de `store.js`. Los cambios son listas `[{ type: 'put'|'del', collection, record|id }]`. `repairs()` añade los arreglos de rebote (lo que colgaba de algo borrado; tareas de quien perdió el acceso, que quedan sin asignar). Si se modifica un registro en el sitio, la pantalla no se actualiza: la lista reutiliza filas comparando objetos.
- **La interfaz lee siempre `Store.visible`** (o `App.data()`), lo que ve el usuario actual; `Store.state` es todo. `Store.task(id)` y `Store.project(id)` devuelven solo lo visible.
- **Un campo nuevo va en `Model`** (`normalize`/`clean`): todo lo que se carga o importa pasa por ahí, y lo que no reconoce se pierde.
- **Una acción nueva con permiso** se declara en `ACTIONS` de `permissions.js`, la comprueba `Store` con `demand()`, y la interfaz la oculta con `App.can()`.
- **Si los datos guardados no se pueden leer, no se guarda nada encima** salvo que el repositorio diga que es seguro (`err.kept`). Si falla leer un cambio de otra pestaña, `Store` conserva lo último leído y rechaza cambios hasta recargar.
- **Lo que borra o cambia se puede deshacer**: las operaciones devuelven `undo` y la interfaz lo ofrece en `App.toast()` o `App.change()`. Deshacer no comprueba permisos; se ofrece solo a quien acaba de hacer el cambio.
- **Un color nuevo** va en `COLORS` (`core.js`), en `[data-color='…']` (`styles.css`) y en `COLOR_ORDER` (`store.js`).
- **Fechas: siempre cadenas `AAAA-MM-DD` en hora local**, comparables con `<`. No uses `toISOString()` ni `new Date('AAAA-MM-DD')`: trabajan en UTC y desplazan el día.
- **El texto del usuario entra al DOM solo como texto** (`Dom.el`). Nunca `innerHTML`. Los adjuntos que no son imagen ni PDF solo se descargan, nunca se abren: un HTML ajeno tendría acceso a los datos.
- **Redibujar no puede robar el foco ni lo que se está escribiendo.** Las partes que rehacen nodos guardan y restauran el foco; la lista usa `Dom.reconcile()`; la pantalla de tarea no pisa un campo con el foco o con cambios sin guardar.
- **La lista dibuja como mucho `PAGE` filas** («Mostrar más»), para que la velocidad no dependa del total de tareas.

### Puntos de extensión de la interfaz

Las piezas se registran y `App`/`Router` las llaman sin conocerlas por su nombre. Para añadir algo, usa estos en vez de editar las piezas ajenas:

| Registro | Para |
|---|---|
| `App.addPart({ render() })` | Cualquier cosa que se redibuja tras cada cambio |
| `App.addView({ id, label, count, … })` | Una vista de la barra lateral (Hoy, Asignadas a mí…) |
| `Router.add(name, { show, hide, update })`, `Router.guard(fn)` | Una pantalla con su dirección (`#/tarea/<id>`, `#/equipo`); el guardia desvía a `#/entrar` sin sesión |
| `TaskScreen.addPanel({ id, title, order, mount })` | Un panel en la pantalla de tarea (subtareas, comentarios, adjuntos) |
| `List.addBadge({ key(task), render(task) })` | Una marca en cada fila; `key` entra en la caché de la fila |
| `Composer.addField({ node, value, reset, sync })` | Un control en la entrada rápida |

### Entrada rápida

`Core.parse` extrae fecha, `#proyecto`, `@persona` y `!` de textos como `Pintar la valla el viernes #Obra @Luis !`.

- Las expresiones regulares se aplican sobre `fold(texto)` (sin tildes, en minúsculas), que **conserva la longitud** para poder recortar el original con los mismos índices.
- `NOT_A_DEADLINE` descarta lo que parece fecha y no lo es («por la mañana», «cada lunes», «informe del lunes»). Dentro de un `#proyecto` o `@persona` no se buscan fechas.
- En la entrada rápida, la prioridad es: control elegido a mano > texto > contexto de la vista (proyecto abierto, día seleccionado, Hoy, Asignadas a mí). Lo fijado a mano deja de leerse del texto mediante `skip`.
