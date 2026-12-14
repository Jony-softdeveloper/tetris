# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla + HTML5 Canvas. Sin dependencias, sin build, sin tests, sin linter. README.md en español.

## Ejecutar

- Abrir `index.html` directo en el navegador, o servidor local: `python3 -m http.server 8000`.

## Arquitectura

Tres archivos, todo el juego en `game.js` (script clásico, no módulo, `'use strict'`):

- `index.html`: define los IDs que `game.js` busca con `getElementById` (`board`, `next-canvas`, `hold-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, `start-overlay`, `start-btn`, `start-scores`, `over-extra`, `over-scores`, `name-form`, `name-input`, `save-name-btn`, clase `.reset-scores-btn`). Renombrar un ID rompe el juego.
- `game.js`: estado global mutable (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`...) declarado con `let` y reiniciado en `init()`.
  - Piezas: matrices con índice de color (1–8) en `PIECES`, que indexa también `COLORS`. 0 = vacío. Incluye la pieza Screw (3×3 hueca, índice 8). Nuevo tipo de pieza = añadir a ambos arrays; `randomPiece` usa `PIECES.length - 1`, no requiere ajuste.
  - Flujo: `loop` (requestAnimationFrame) acumula `dropAccum` y baja la pieza al superar `dropInterval`; si colisiona → `lockPiece` → `merge` → `clearLines` → `spawn`. `spawn` llama a `endGame` si la nueva pieza colisiona.
  - `clearLines` calcula puntaje (`LINE_SCORES * level`), nivel (cada 10 líneas) y `dropInterval` (`max(100, 1000 - (level-1)*90)`).
  - Hold: `hold` (tipo o `null`) + `holdUsed`; `holdPiece` guarda/intercambia la pieza actual (una vez por pieza, `lockPiece` desbloquea). `drawPreview` dibuja next/hold.
  - Rotación: `rotateCW` + wall kicks simples `[0,-1,1,-2,2]` en `tryRotate` (no SRS).
  - Pausa/game over reutilizan el mismo `#overlay` (título y puntaje cambian por texto); pausar cancela el rAF y reanudar relanza `loop`.
- Records locales (en `game.js`): clave `localStorage` `tetris.highscores` con `scores` (top 5 `{name, score, lines, level, date}`), `bestCombo`, `maxLines`; `loadRecords`/`saveRecords` envuelven todo en try/catch. `combo`/`maxCombo` se actualizan en `clearLines` y se reinician en `init`. `endGame` llama a `recordGameEnd` (actualiza stats, muestra `#over-extra` con tabla y formulario de nombre si entra en el top); `commitPendingScore` guarda la entrada (también al pulsar Reiniciar). Nombres siempre con `textContent`.
- Pantalla de inicio: `#start-overlay` con tabla y botón `#start-btn`; flag `started` (false hasta pulsar Jugar) bloquea el teclado y `init()` solo se llama desde ese botón. El keydown global ignora eventos cuyo target es un `<input>`.
- `style.css`: estilos; el overlay se oculta con la clase `hidden`.

Texto de UI mezcla inglés (etiquetas HUD) y español (overlay, controles).
