'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#A18262', // I - brown
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#00FFFF', // J - aqua
  '#ffb74d', // L - orange
  '#f06292', // Screw - pink
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],  // I
  [[2,2],[2,2]],                              // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Screw (hollow 3x3)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');
const startScores = document.getElementById('start-scores');
const overExtra = document.getElementById('over-extra');
const overScores = document.getElementById('over-scores');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const saveNameBtn = document.getElementById('save-name-btn');
const resetScoresBtns = document.querySelectorAll('.reset-scores-btn');

const STORAGE_KEY = 'tetris.highscores';
const MAX_SCORES = 5;
const MAX_NAME_LENGTH = 12;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, hold, holdUsed;
let started = false;            // false until "Jugar" is pressed on the start screen
let combo, maxCombo;            // consecutive locks that cleared lines (current / best this game)
let pendingScore = null;        // game-over score waiting for a name, or null

// ---- High scores (localStorage) ----

function loadRecords() {
  const records = { scores: [], bestCombo: 0, maxLines: 0 };
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (data && typeof data === 'object') {
      if (Array.isArray(data.scores)) {
        records.scores = data.scores
          .filter(e => e && typeof e.score === 'number')
          .map(e => ({
            name: String(e.name ?? '').slice(0, MAX_NAME_LENGTH),
            score: e.score,
            lines: Number(e.lines) || 0,
            level: Number(e.level) || 1,
            date: String(e.date ?? ''),
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_SCORES);
      }
      records.bestCombo = Number(data.bestCombo) || 0;
      records.maxLines = Number(data.maxLines) || 0;
    }
  } catch (err) {
    // corrupt JSON or storage unavailable: start with empty records
  }
  return records;
}

function saveRecords(records) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (err) {
    // storage unavailable or full: records just won't persist
  }
}

function qualifiesForTop(records, value) {
  return value > 0 &&
    (records.scores.length < MAX_SCORES || value > records.scores[records.scores.length - 1].score);
}

// Renders the top table + stats into container; highlightIndex marks the saved row
function renderRecords(container, records, highlightIndex) {
  container.textContent = '';
  const title = document.createElement('p');
  title.className = 'scores-title';
  title.textContent = 'MEJORES PUNTUACIONES';
  container.appendChild(title);

  if (records.scores.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'scores-empty';
    empty.textContent = 'Sin records todavía';
    container.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'scores-table';
    records.scores.forEach((entry, i) => {
      const tr = document.createElement('tr');
      if (i === highlightIndex) tr.className = 'highlight';
      [`${i + 1}.`, entry.name || '---', entry.score.toLocaleString(), `${entry.lines} L`].forEach(text => {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      table.appendChild(tr);
    });
    container.appendChild(table);
  }

  const stats = document.createElement('p');
  stats.className = 'scores-stats';
  stats.textContent = `Mejor combo: ${records.bestCombo} · Máx. líneas: ${records.maxLines}`;
  container.appendChild(stats);
}

function refreshRecordViews(highlightIndex) {
  const records = loadRecords();
  renderRecords(startScores, records, -1);
  renderRecords(overScores, records, highlightIndex ?? -1);
}

// Saves the pending game-over score with the typed name; returns its row index
function commitPendingScore() {
  if (!pendingScore) return -1;
  const records = loadRecords();
  const entry = pendingScore;
  entry.name = nameInput.value.trim().slice(0, MAX_NAME_LENGTH) || 'Anónimo';
  pendingScore = null;
  records.scores.push(entry);
  // stable sort: on ties the older entry keeps its place above the new one
  records.scores.sort((a, b) => b.score - a.score);
  records.scores = records.scores.slice(0, MAX_SCORES);
  saveRecords(records);
  nameForm.classList.add('hidden');
  const index = records.scores.indexOf(entry);
  refreshRecordViews(index);
  return index;
}

function recordGameEnd() {
  const records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords(records);
  if (qualifiesForTop(records, score)) {
    pendingScore = { name: '', score, lines, level, date: new Date().toISOString() };
    nameInput.value = '';
    nameForm.classList.remove('hidden');
  } else {
    pendingScore = null;
    nameForm.classList.add('hidden');
  }
  overExtra.classList.remove('hidden');
  refreshRecordViews(-1);
  if (pendingScore) nameInput.focus();
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  return createPiece(Math.floor(Math.random() * (PIECES.length - 1)) + 1);
}

function createPiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  } else {
    combo = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
  holdUsed = false;
  drawHold();
}

function holdPiece() {
  if (holdUsed) return;
  if (hold === null) {
    hold = current.type;
    spawn();
  } else {
    const swapIn = createPiece(hold);
    // Swapped-in piece has no room: ignore hold instead of ending the game
    if (collide(swapIn.shape, swapIn.x, swapIn.y)) return;
    hold = current.type;
    current = swapIn;
  }
  holdUsed = true;
  dropAccum = 0;
  drawHold();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = '#22222e';
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawPreview(context, cvs, shape, alpha) {
  const PB = 30;
  context.clearRect(0, 0, cvs.width, cvs.height);
  if (!shape) return;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(context, offX + c, offY + r, shape[r][c], PB, alpha);
}

function drawNext() {
  drawPreview(nextCtx, nextCanvas, next.shape);
}

function drawHold() {
  const shape = hold === null ? null : PIECES[hold];
  drawPreview(holdCtx, holdCanvas, shape, holdUsed ? 0.3 : 1);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  recordGameEnd();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  // endGame() may run inside this frame (via lockPiece); don't schedule another one
  if (gameOver) return;
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  hold = null;
  holdUsed = false;
  combo = 0;
  maxCombo = 0;
  pendingScore = null;
  overExtra.classList.add('hidden');
  next = randomPiece();
  spawn();
  drawHold();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!started) return;
  // Typing a name: game keys must not act (and Space must keep working)
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      if (!e.repeat) holdPiece();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

// Unsaved qualifying score is kept with the default name before restarting
restartBtn.addEventListener('click', commitPendingScore);
restartBtn.addEventListener('click', init);

saveNameBtn.addEventListener('click', commitPendingScore);
nameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') commitPendingScore();
});

resetScoresBtns.forEach(btn => btn.addEventListener('click', () => {
  if (!confirm('¿Borrar todos los records?')) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    // storage unavailable: nothing to remove
  }
  // a pending score can no longer be saved against the cleared table
  pendingScore = null;
  nameForm.classList.add('hidden');
  refreshRecordViews(-1);
}));

startBtn.addEventListener('click', () => {
  started = true;
  startOverlay.classList.add('hidden');
  startBtn.blur();
  init();
});

// Game starts only when "Jugar" is pressed (no loop, no input before that)
refreshRecordViews(-1);
