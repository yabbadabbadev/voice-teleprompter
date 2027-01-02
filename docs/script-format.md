# Formato de guiones con línea temporal

Voice Teleprompter funciona con texto plano normal, pero también entiende un formato ligero en **Markdown anotado** con dos capas:

1. **Capa hablada:** los párrafos que lees en voz alta (y que sigue el reconocimiento de voz).
2. **Capa temporal y de producción:** encabezados de sección con tiempos (`[MM:SS]` o `[MM:SS-MM:SS]`) y acotaciones visuales (`>`) que **no** se alinean por voz ni cuentan como palabras a decir.

Si tu guion no tiene ningún encabezado con marca de tiempo válida, la aplicación funciona exactamente igual que siempre (sin reloj ni barra lateral de tiempo).

---

## Sintaxis rápida

### 1. Encabezados de sección con tiempo

Empiezan por `##` o `###`, seguido del tiempo entre corchetes y el título (con etiqueta opcional separada por `·`):

```md
## [0:00-0:25] Apertura · A cámara
## [0:45] Demo 1: Flujo principal · Voz en off
### [1:10–1:45] Caso práctico · Pantalla completa
```

- **Formato de tiempo:** `M:SS` o `MM:SS` (segundos entre `00` y `59`).
- **Rango explícito:** usa guion corto (`-`) o semirraya (`–`).
- **Solo tiempo de inicio:** si omites el final (`[0:45]`), el fin se calcula automáticamente usando el inicio de la siguiente sección.
- **Etiqueta opcional:** el texto tras el primer `·` se muestra como insignia de modo (por ejemplo `A cámara`, `Voz en off`).
- **Sin título:** si no escribes texto tras `]`, se asigna automáticamente `Sección 1`, `Sección 2`, etc.

### 2. Acotaciones visuales no locutables (`>`)

Cualquier línea que empiece por `>` (en modo línea temporal) es una nota de dirección o producción:

```md
> Placa superior: «DEMO EN DIRECTO»
Cuando empieza la demostración, todo ocurre en un solo paso.
> Zoom suave al panel izquierdo
Observa cómo el indicador se actualiza al instante.
```

- Se muestra atenuada justo encima del bloque que anota.
- **Nunca** entra al reconocedor de voz ni suma palabras al contador.
- Si pones una línea `>` en mitad de un párrafo (sin línea en blanco alrededor), divide el texto en dos bloques y queda pegada justo encima de la línea siguiente.

### 3. Bloques de lectura

Igual que en el editor normal, separa cada frase o párrafo gancho con una **línea en blanco**.

---

## Reglas y casos límite

- **Compatibilidad hacia atrás:** sin encabezados de tiempo válidos, las líneas `>` se tratan como texto hablado normal.
- **Sección final sin hora de cierre:** si la última sección tiene texto hablado y no indica hora final (ni va seguida de un marcador de cierre), su duración se estima a **150 palabras/min** (mínimo 5 segundos).
- **Marcador de cierre sin texto:** una sección final sin palabras habladas (p. ej. `## [2:42] Placa final`) cierra la sección anterior en `2:42` y fija la duración total del reloj.
- **Secciones solo con acotaciones:** si una sección solo tiene líneas `>`, se conservan y se muestran sin crear tokens de voz.
- **Texto previo al primer encabezado:** se conserva y se alinea por voz; el reloj corre normal y el indicador de adelanto/retraso permanece oculto hasta entrar en la primera sección con tiempo.
- **Marcas inválidas o invertidas:** una marca con segundos `>= 60` (p. ej. `[1:99]`) se ignora como encabezado y queda como texto normal. En un rango invertido (p. ej. `[0:30-0:20]`), se descarta el fin explícito y se calcula desde la siguiente sección o por palabras.
- **Orden temporal:** escribe siempre los encabezados en orden cronológico ascendente.

---

## Ejemplos

### Ejemplo mínimo

```md
## [0:00-0:15] Introducción · A cámara
Hoy te muestro en dos minutos cómo organizar un guion cronometrado.

## [0:15-0:30] Cierre
Gracias por ver este vídeo y nos vemos en el próximo.
```

### Ejemplo de vídeo tipo pitch con acotaciones y cierre

```md
## [0:00-0:25] Apertura · A cámara
> Placa superior: «PROYECTO DEMO»
Imagina explicar tu proyecto en menos de tres minutos sin perder el ritmo.

> Pastilla: «3 pasos claros»
Todo depende de tener separadas tus palabras de las notas visuales y del tiempo esperado.

## [0:25] La propuesta · Voz en off
> Entra diagrama general con zoom suave
Aquí ves el flujo completo: primero el problema, después la demostración y por último el cierre.

## [0:55] Demostración · Voz en off
> Cambio a captura de pantalla · cursor en el botón principal
Con un solo clic el usuario inicia la sesión y la interfaz muestra solo lo necesario.

## [1:30] Vuelta a cámara · A cámara
En resumen, simplificar la pantalla ayuda a que el mensaje llegue claro desde el primer segundo.

## [1:50] Placa final
> Fundido a logotipo y créditos (3 s)
```

---

## Prompt para tu agente

Copia y pega este bloque en tu agente junto con tu Google Doc, escaleta o borrador para convertirlo al formato exacto de Voice Teleprompter:

````text
Convierte el siguiente guion/storyboard al formato de Markdown anotado de Voice Teleprompter.

Reglas estrictas:
1. Conserva literalmente el texto locutable (no resumas, no inventes ni reformules frases habladas).
2. Elimina secciones no habladas (fichas técnicas, tablas de escaleta, inventarios de archivos, checklists).
3. Convierte cada cambio de sección/escena en un encabezado:
   ## [M:SS] Título · Modo
   o, si el documento indica inicio y fin claros:
   ## [M:SS-M:SS] Título · Modo
   (ej. Modo = "A cámara" o "Voz en off"). Si el encabezado original mete texto dentro de los corchetes (como "[0:45 · DEMO 1]"), sácalo fuera: "## [0:45] Demo 1".
4. Convierte todas las acotaciones visuales, cambios de plano, pastillas, zooms o notas de dirección en líneas independientes que empiecen por `> `, colocadas justo encima del párrafo que anotan.
5. Mantén líneas en blanco entre párrafos hablados.
6. Si el documento incluye una marca de placa final o cierre sin voz (p. ej. 2:42), añádela al final como `## [2:42] Placa final` (y su acotación en `> ` si existe) para fijar la duración total del reloj.
7. Comprueba que todas las marcas de tiempo tengan segundos entre 00 y 59 y estén en orden cronológico ascendente.
8. Devuelve únicamente el guion resultante listo para pegar en el editor o guardar como archivo `.md`.
````
