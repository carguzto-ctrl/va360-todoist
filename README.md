# Al día · va360-todoist

Una lista de tareas sencilla y muy rápida, organizada por proyectos, colores y fechas límite.

> 🎓 **Este proyecto es una clase de mi curso de Claude Code.** La app se construyó conversando con [Claude Code](https://claude.com/claude-code): se le pidió una aplicación de tareas «sencilla, pero organizable» y que funcionara muy rápido en la web. Este repositorio es el resultado.

## Pruébala

No hay que instalar nada:

1. Descarga el proyecto con el botón verde **Code → Download ZIP** y descomprímelo.
2. Abre `index.html` con doble clic.

## Qué hace

- **Todo en una línea:** escribe `Pagar la luz el viernes #Casa !` y crea la tarea con su fecha, su proyecto y marcada como importante.
- **Proyectos y colores:** cada proyecto tiene un color, y cada tarea puede llevar el suyo.
- **Vista de dos semanas:** una franja muestra cuántas tareas hay cada día. Arrastra una tarea a otro día para cambiarle la fecha.
- **Orden a tu gusto:** agrupa por fecha, proyecto o color, filtra y busca.
- **Deshacer** al completar, mover o eliminar.
- **Modo oscuro** y diseño adaptado al móvil.

Atajos de teclado: `N` para una tarea nueva y `/` para buscar.

## Dónde se guardan las tareas

Solo en tu navegador: no hay servidor ni cuentas. Si borras los datos del navegador, se pierden, así que usa **Exportar copia** de vez en cuando.

## Cómo está hecha

HTML, CSS y JavaScript nativos, sin frameworks ni dependencias.

| Archivo | Qué contiene |
|---|---|
| `index.html` | La estructura de la página |
| `styles.css` | El diseño, en claro y oscuro |
| `js/core.js` | La lógica: fechas, filtros y lectura de lo que escribes |
| `js/store.js` | Los datos y cómo se guardan |
| `js/app.js` | La interfaz |
| `CLAUDE.md` | Las instrucciones que Claude Code lee para trabajar en el proyecto |
