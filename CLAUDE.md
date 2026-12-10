# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

**Al día**: lista de tareas por proyectos, colores y fechas límite. HTML, CSS y JavaScript nativos, sin dependencias ni backend. La interfaz, los comentarios y los commits (Conventional Commits) van en español.

## Comandos

No hay build, lint ni tests en el repo. Para ejecutar la app se abre `index.html` con doble clic.

El ordenador de desarrollo no tiene Node ni Python. Para verificar cambios se usa Edge sin ventana (Git Bash), sobre una copia de `index.html`, `styles.css` y `js/` fuera del repo:

```bash
# En la copia: test.html = index.html + un script propio que actúa sobre la página y deja el resultado en el DOM
sed 's#</head>#<script defer src="prueba.js"></script></head>#' index.html > test.html

EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
COPIA="$(cygpath -m "$PWD")"

# Ejecutar y leer el DOM resultante
"$EDGE" --headless=new --user-data-dir="$COPIA/perfil" --virtual-time-budget=8000 --dump-dom "file:///$COPIA/test.html"

# Captura de pantalla
"$EDGE" --headless=new --user-data-dir="$COPIA/perfil" --virtual-time-budget=2000 --window-size=1200,850 --screenshot="$COPIA/captura.png" "file:///$COPIA/index.html"
```

- `--virtual-time-budget` congela `performance.now()`: quítalo para medir rendimiento.
- El `localStorage` persiste en `perfil/`: bórralo entre ejecuciones.
- La ventana sin cabeza no baja de unos 500 px: para ver el móvil, carga la página en un `<iframe>` de 390 px.

## Arquitectura

Tres scripts clásicos, en este orden de carga, que se comunican por los globales `Core` y `Store`. **No son módulos ES a propósito**: `import` no funciona con `file://` y rompería el doble clic.

| Archivo | Responsabilidad |
|---|---|
| `js/core.js` → `Core` | Lógica pura, sin DOM: fechas, lectura de la entrada rápida, filtros, orden y grupos |
| `js/store.js` → `Store` | Estado, operaciones y guardado en `localStorage` |
| `js/app.js` | Interfaz: dibuja el estado y atiende eventos |

Flujo: evento → operación de `Store` → `commit()` guarda y avisa → `render()` redibuja todo. El estado de la interfaz (vista, filtros, agrupación) vive aparte, en `ui` dentro de `app.js`, y se cambia con `setUI()`.

### Reglas que no se ven leyendo un solo archivo

- **El estado es inmutable.** `row()` reutiliza el nodo de una fila si `task` y `project` son los mismos objetos. Si se modifica una tarea en el sitio, la pantalla no se actualiza.
- **Un campo nuevo de tarea o proyecto debe añadirse a `clean()`** en `store.js` (además de a los valores por defecto de `addTask`). Todo lo cargado o importado pasa por ahí, y lo que no reconoce se pierde al recargar.
- **Un color nuevo va en tres sitios:** `COLORS` (`core.js`), `[data-color='…']` (`styles.css`) y el orden de `freeColor()` (`store.js`). El color de una tarea es el suyo o, si no tiene, el de su proyecto: usa `Core.colorOf`.
- **Fechas: siempre cadenas `AAAA-MM-DD` en hora local**, comparables con `<`. No uses `toISOString()` ni `new Date('AAAA-MM-DD')`: trabajan en UTC y desplazan el día.
- **`render()` destruye los nodos** de la barra lateral, la franja de días y los filtros. Cada función guarda y restaura el foco de teclado; cualquier parte nueva debe hacer lo mismo. La lista usa `reconcile()`, que lo conserva.
- **La lista dibuja como mucho `PAGE` filas** (botón «Mostrar más»), para que la velocidad no dependa del total de tareas.
- **El texto del usuario entra al DOM solo como texto**, con `el()`. Nunca `innerHTML`.
- **Lo que borra se puede deshacer:** `removeTask`, `removeProject` e `importData` devuelven cómo deshacer, y la interfaz lo ofrece en `toast()`. Borrar un proyecto no borra sus tareas.

### Entrada rápida

`Core.parse` extrae fecha, `#proyecto` y `!` de textos como `Pagar la luz el viernes #Casa !`.

- Las expresiones regulares se aplican sobre `fold(texto)` (sin tildes, en minúsculas), que **conserva la longitud** para poder recortar el original con los mismos índices.
- `NOT_A_DEADLINE` descarta lo que parece fecha y no lo es («por la mañana», «cada lunes», «informe del lunes»).
- En `draft()` (`app.js`) la prioridad es: control elegido a mano > texto > contexto de la vista (proyecto abierto, día seleccionado u Hoy). Lo fijado a mano deja de leerse del texto mediante `skip`.
