# Voice Teleprompter

Teleprompter web en español, 100 % en cliente, que desplaza el guion en tiempo real siguiendo tu voz mediante reconocimiento de voz en el navegador.

## Acceso a la aplicación

**[https://voice-teleprompter-nine.vercel.app](https://voice-teleprompter-nine.vercel.app)**

Escanea el código QR desde un iPad o un iPhone para abrir la web directamente:

<p align="center">
  <img src="docs/assets/qr-vercel.png" alt="Código QR de acceso a Voice Teleprompter en Vercel" width="180">
</p>

> **Compatibilidad:** el seguimiento por voz usa la Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) y está pensado para **Google Chrome en macOS** con conexión a red. En iPad, iPhone u otros navegadores sin soporte de reconocimiento de voz, el editor, el scroll manual y el auto-scroll constante funcionan igualmente.

---

## Funcionalidad básica

1. **Editor de guiones en texto plano**
   - Escribe el guion y separa cada frase gancho con una línea en blanco para dividirlo en bloques.
   - Muestra el contador de bloques y palabras en vivo y guarda automáticamente el texto y los ajustes en `localStorage`.
   - Permite cargar archivos **`.txt` o `.md`** (hasta 1 MB) mediante el botón *Cargar archivo* o arrastrando y soltando sobre el editor. Si ya hay texto, pregunta si quieres *Reemplazar*, *Añadir al final* o *Cancelar*.

2. **Seguimiento por voz en español (`es-ES`)**
   - Escucha continua con reconexión automática ante cortes transitorios.
   - Normalización específica para español (tildes, puntuación, números escritos y equivalencias fonéticas) y alineación hacia delante por defecto para evitar saltos accidentales hacia atrás.
   - Diferenciación visual durante la lectura: la próxima palabra a leer se resalta en azul (`#38bdf8`), la palabra recién reconocida emite un destello verde breve (desactivado si el sistema tiene `prefers-reduced-motion: reduce`) y las palabras ya leídas se atenúan.

3. **Controles en pantalla (HUD)**
   - Barra superior que se atenúa automáticamente mientras el micrófono está escuchando y vuelve a aparecer al pasar el cursor o enfocarla.
   - Permite pausar/reanudar la escucha, activar el auto-scroll constante y ajustar su velocidad (`15–180 px/s`), cambiar el tamaño de fuente (`20–96 px`), regular el ancho de columna (`360–1000 px`), activar el modo espejo horizontal, abrir el panel de depuración (`Debug`), consultar los atajos (`?`) y volver al editor.
   - Durante la lectura puedes hacer **clic en cualquier palabra** para saltar directamente a ella.

4. **Guiones con línea temporal y ritmo (opcional)**
   - Añade encabezados de sección con tiempos (`## [0:00-0:25] Apertura · A cámara` o `## [0:45] Demo`) y acotaciones visuales (`> ...`) que no se leen ni interfieren con el reconocimiento de voz.
   - Durante la lectura aparecen un cronómetro en marcha (que sigue corriendo aunque pauses la escucha, con botón `↺` para reiniciar), un indicador de adelanto/retraso y una línea de tiempo vertical clicable para saltar de sección.
   - Consulta la especificación y el **prompt listo para tu agente** en [`docs/script-format.md`](docs/script-format.md).

5. **Modo sin conexión y PWA**
   - Instalable como Progressive Web App (PWA).
   - Sin conexión siguen disponibles la edición, el scroll manual y el auto-scroll constante; únicamente el reconocimiento de voz requiere red.

---

## Atajos de teclado

Pulsa `?` en la aplicación para abrir este mismo esquema en modo interactivo (distribución **ES-ISO**):

<p align="center">
  <img src="docs/assets/keyboard-shortcuts-es-iso.svg" alt="Esquema de teclado ES-ISO con los atajos de Voice Teleprompter" width="820">
</p>

| Tecla | Acción | Ámbito |
| :--- | :--- | :--- |
| `?` | Mostrar atajos de teclado | Global (fuera de campos de texto) |
| `Esc` | Cerrar modal o volver al editor | Global |
| `⌘ / Ctrl + Enter` | Iniciar prompter | Editor |
| `Espacio` | Pausar o reanudar escucha | Prompter |
| `R` | Reiniciar bloque actual | Prompter |
| `S` | Auto-scroll constante | Prompter |
| `↑` | Scroll manual arriba y re-anclaje | Prompter |
| `↓` | Scroll manual abajo y re-anclaje | Prompter |
| `+` (o `=`) | Aumentar tamaño de fuente | Prompter |
| `-` (o `_`) | Reducir tamaño de fuente | Prompter |
| `M` | Espejo horizontal | Prompter |
| `D` | Panel de depuración (transcripción y métricas de alineación) | Prompter |

Durante la lectura también puedes usar la rueda del ratón o hacer clic en cualquier palabra para re-anclar el cursor.

---

## Desarrollo local

**Requisitos:** Node.js `26.15.1` (ver [`.nvmrc`](.nvmrc)).

```bash
npm ci
npm run dev
```

### Scripts disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Arranca el servidor de desarrollo con Vite |
| `npm run lint` | Ejecuta Oxlint en todo el repositorio |
| `npm test -- --run` | Ejecuta la batería de tests en Vitest (navegador headless con Playwright) |
| `npm run build` | Comprueba tipos (`tsc -b`) y genera el bundle de producción |
| `npm run preview` | Sirve en local el build de producción |

### Arquitectura

Flujo unidireccional en cliente sin backend:

- `src/speech/` — proveedor de reconocimiento de voz (`WebSpeechProvider` tras la interfaz `SpeechProvider`).
- `src/core/` — módulos puros de TypeScript sin dependencias de DOM ni React (`scriptParser`, `scriptDocument`, `spanishNormalizer`, `alignmentEngine`).
- `src/components/` — interfaz (`EditorView`, `PrompterView`, `PrompterHud`, `KeyboardShortcutsModal`, `DebugDrawer`).
- `src/storage/` — persistencia en `localStorage`.

Más detalles de convenciones y diseño en [`AGENTS.md`](AGENTS.md), [`docs/superpowers/`](docs/superpowers/) y [`CHANGELOG.md`](CHANGELOG.md).
