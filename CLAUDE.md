# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla + HTML5 Canvas. Sin dependencias, sin build, sin tests, sin linter. README.md en español.

## Ejecutar

- Abrir `index.html` directo en el navegador, o servidor local: `python3 -m http.server 8000`.

## Arquitectura

Tres archivos, todo el juego en `game.js` (script clásico, no módulo, `'use strict'`):

- `index.html`: define los IDs que `game.js` busca con `getElementById` (`board`, `next-canvas`, `hold-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, `skin-select`). Renombrar un ID rompe el juego.
- `game.js`: estado global mutable (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`...) declarado con `let` y reiniciado en `init()`.
  - Piezas: matrices con índice de color (1–8) en `PIECES`, que indexa también `COLORS`. 0 = vacío. Incluye la pieza Screw (3×3 hueca, índice 8). Nuevo tipo de pieza = añadir a `PIECES` y a `colors` de cada skin en `SKINS`; `randomPiece` usa `PIECES.length - 1`, no requiere ajuste.
  - Skins: `SKINS` (`retro`, `neon`, `pastel`, `pixel`), cada una con `colors[]` (1–8, mismo orden que `PIECES`), `grid` y `drawBlock(context,x,y,color,size)` propio. `COLORS` es un `let` que apunta a los colores de la skin activa; `drawBlock` global hace `save/restore` (evita fugas de `shadowBlur`/alpha) y delega a la skin. `applySkin(name, persist)` cambia skin, clase `skin-<name>` en `body` (fondos de canvas en CSS), guarda en `localStorage` (`tetris.skin`, con try/catch, fallback `retro`) y llama `redrawAll` (necesario en pausa/game over, donde el rAF está cancelado). `#skin-select` hace `blur()` tras cambiar y el handler de `keydown` ignora eventos del select.
  - Flujo: `loop` (requestAnimationFrame) acumula `dropAccum` y baja la pieza al superar `dropInterval`; si colisiona → `lockPiece` → `merge` → `clearLines` → `spawn`. `spawn` llama a `endGame` si la nueva pieza colisiona.
  - `clearLines` calcula puntaje (`LINE_SCORES * level`), nivel (cada 10 líneas) y `dropInterval` (`max(100, 1000 - (level-1)*90)`).
  - Hold: `hold` (tipo o `null`) + `holdUsed`; `holdPiece` guarda/intercambia la pieza actual (una vez por pieza, `lockPiece` desbloquea). `drawPreview` dibuja next/hold.
  - Rotación: `rotateCW` + wall kicks simples `[0,-1,1,-2,2]` en `tryRotate` (no SRS).
  - Pausa/game over reutilizan el mismo `#overlay` (título y puntaje cambian por texto); pausar cancela el rAF y reanudar relanza `loop`.
- `style.css`: estilos; el overlay se oculta con la clase `hidden`.

Texto de UI mezcla inglés (etiquetas HUD) y español (overlay, controles).
