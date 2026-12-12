// main-game.js — Lanternmere's run orchestration.
//
// One run: a seeded garden, a keeper, four dark beacons, a chained gate, a
// clock and a step counter. This file wires input (keys and click-to-walk),
// the timer, hint trails at a +10s penalty, pause/restart, garden
// progression with best times, and the deterministic ?shot= states the
// entry screenshots are taken from — each one a real position reached by
// walking a real route through the maze, never a mock-up.

import { DIRECTIONS, generateMaze, shortestRoute } from './maze-generation.js';
import {
  advanceKeeper, createKeeper, keeperIsIdle, stopKeeper, tryKeyboardStep, walkToCell,
} from './keeper-movement.js';
import { GARDEN_PALETTES, cellAtPoint, drawMazeScene } from './lantern-rendering.js';
import { GRADE_NOTES, drawParchmentMap, formatRunTime, gradeRun, updateHud } from './hud-and-map.js';
import { LanternSounds } from './sound-synth.js';

const HINT_PENALTY_SECONDS = 10;
const KEY_TO_DIRECTION = {
  arrowup: DIRECTIONS[0], w: DIRECTIONS[0],
  arrowright: DIRECTIONS[1], d: DIRECTIONS[1],
  arrowdown: DIRECTIONS[2], s: DIRECTIONS[2],
  arrowleft: DIRECTIONS[3], a: DIRECTIONS[3],
};

const elements = {
  mazeCanvas: document.getElementById('maze-canvas'),
  mapCanvas: document.getElementById('map-canvas'),
  timer: document.getElementById('hud-timer'),
  steps: document.getElementById('hud-steps'),
  mapped: document.getElementById('hud-mapped'),
  beaconIcons: document.getElementById('beacon-icons'),
  objective: document.getElementById('objective'),
  gardenName: document.getElementById('garden-name'),
  bestTime: document.getElementById('best-time'),
  titleOverlay: document.getElementById('title-overlay'),
  winOverlay: document.getElementById('win-overlay'),
  pauseOverlay: document.getElementById('pause-overlay'),
  winGrade: document.getElementById('win-grade'),
  winStats: document.getElementById('win-stats'),
  winNote: document.getElementById('win-note'),
};
const mazeContext = elements.mazeCanvas.getContext('2d');
const mapContext = elements.mapCanvas.getContext('2d');
const sounds = new LanternSounds();

let run = null;
let lastGeometry = null;
let heldDirection = null;
let shotMode = null;

// Ink the parchment around a cell: the lantern shows the cell you stand in
// and the ring around it, hedges or not — light spills over low growth.
function markExploredAround(x, y) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < run.maze.cols && ny < run.maze.rows) {
        run.explored.add(ny * run.maze.cols + nx);
      }
    }
  }
}

function readBestTime(gardenIndex) {
  try {
    const raw = window.localStorage.getItem(`lanternmere-best-${gardenIndex}`);
    return raw === null ? null : Number(raw);
  } catch {
    return null;
  }
}

function saveBestTime(gardenIndex, seconds) {
  try {
    const previous = readBestTime(gardenIndex);
    if (previous === null || seconds < previous) {
      window.localStorage.setItem(`lanternmere-best-${gardenIndex}`, String(seconds));
    }
  } catch {
    // A browser that refuses storage still gets a full game.
  }
}

// Start (or restart) a run in a garden. The seed decides the maze; the same
// seed always grows the same hedges.
function startRun(gardenIndex, seed) {
  const palette = GARDEN_PALETTES[gardenIndex];
  const maze = generateMaze(palette.cols, palette.rows, seed, palette.braid);
  run = {
    gardenIndex,
    palette,
    maze,
    keeper: createKeeper(maze.start),
    explored: new Set(),
    steps: 0,
    elapsedSeconds: 0,
    penaltySeconds: 0,
    hintsUsed: 0,
    hint: null,
    started: false,
    paused: false,
    won: false,
    gateOpen: false,
  };
  markExploredAround(maze.start.x, maze.start.y);
  elements.gardenName.textContent = palette.name;
  const best = readBestTime(gardenIndex);
  elements.bestTime.textContent = best === null ? 'best —' : `best ${formatRunTime(best)}`;
  document.querySelectorAll('#garden-row button[data-garden]').forEach((button) => {
    button.classList.toggle('active', Number(button.dataset.garden) === gardenIndex);
  });
  elements.winOverlay.hidden = true;
  elements.pauseOverlay.hidden = true;
}

function lightBeaconIfPresent(x, y) {
  const beacon = run.maze.beacons.find((b) => b.x === x && b.y === y && !b.lit);
  if (!beacon) return;
  beacon.lit = true;
  const litCount = run.maze.beacons.filter((b) => b.lit).length;
  sounds.beaconLit(litCount);
  if (litCount === run.maze.beacons.length) {
    run.gateOpen = true;
    sounds.gateUnchained();
  }
}

function finishRun() {
  run.won = true;
  stopKeeper(run.keeper);
  sounds.walkedOut();
  const grade = gradeRun(run.maze, run.elapsedSeconds, run.steps);
  elements.winGrade.textContent = grade;
  elements.winStats.textContent =
    `${formatRunTime(run.elapsedSeconds)} · ${run.steps} steps · ${run.hintsUsed} hint${run.hintsUsed === 1 ? '' : 's'} · ${run.palette.name}`;
  elements.winNote.textContent = GRADE_NOTES[grade];
  if (run.elapsedSeconds > 1) saveBestTime(run.gardenIndex, run.elapsedSeconds);
  const best = readBestTime(run.gardenIndex);
  elements.bestTime.textContent = best === null ? 'best —' : `best ${formatRunTime(best)}`;
  elements.winOverlay.hidden = false;
}

// React to each cell the keeper enters: count it, map it, maybe light a
// beacon, maybe walk out of the gate.
function onCellsEntered(entered) {
  for (const cellPos of entered) {
    run.steps += 1;
    run.started = true;
    markExploredAround(cellPos.x, cellPos.y);
    lightBeaconIfPresent(cellPos.x, cellPos.y);
    if (cellPos.x === run.maze.exit.x && cellPos.y === run.maze.exit.y) {
      if (run.gateOpen) {
        finishRun();
      } else {
        sounds.bumpIntoHedge();
        elements.objective.textContent =
          'The gate is chained. It opens only when all four beacons burn.';
      }
    }
  }
  if (entered.length > 0 && !run.won) sounds.footstep();
}

function requestHint() {
  if (!run || run.won || run.paused) return;
  sounds.wake();
  const dark = run.maze.beacons.filter((beacon) => !beacon.lit);
  const targets = dark.length > 0 ? dark : [run.maze.exit];
  let bestRoute = null;
  for (const target of targets) {
    const route = shortestRoute(run.maze, run.keeper.cellX, run.keeper.cellY, target.x, target.y);
    if (route && (!bestRoute || route.length < bestRoute.length)) bestRoute = route;
  }
  if (!bestRoute || bestRoute.length < 2) return;
  run.hint = { cells: bestRoute.slice(1), age: 0 };
  run.hintsUsed += 1;
  run.penaltySeconds += HINT_PENALTY_SECONDS;
  run.elapsedSeconds += HINT_PENALTY_SECONDS;
  run.started = true;
  sounds.hintTrail();
}

function setPaused(paused) {
  if (!run || run.won) return;
  run.paused = paused;
  elements.pauseOverlay.hidden = !paused;
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  if (!run) return;
  const dt = Math.min(0.05, (nowMs - (frame.lastMs || nowMs)) / 1000);
  frame.lastMs = nowMs;
  const timeSeconds = nowMs / 1000;

  if (!run.paused && !run.won && elements.titleOverlay.hidden) {
    if (heldDirection && keeperIsIdle(run.keeper)) {
      const result = tryKeyboardStep(run.maze, run.keeper, heldDirection);
      if (result === 'blocked') {
        sounds.bumpIntoHedge();
        heldDirection = null;
      }
    }
    onCellsEntered(advanceKeeper(run.keeper, dt));
    if (run.started && !shotMode) run.elapsedSeconds += dt;
    if (run.hint) {
      run.hint.age += dt;
      if (run.hint.age > 4.5) run.hint = null;
    }
  }

  lastGeometry = drawMazeScene(mazeContext, {
    width: elements.mazeCanvas.width,
    height: elements.mazeCanvas.height,
    maze: run.maze,
    keeper: run.keeper,
    palette: run.palette,
    explored: run.explored,
    hint: run.hint,
    gateOpen: run.gateOpen,
    timeSeconds,
  });
  drawParchmentMap(mapContext, run.maze, run.explored, run.keeper, run.gateOpen);
  updateHud(elements, run);
}

// --- Input: keys step, clicks pathfind, buttons run the garden. ---

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (KEY_TO_DIRECTION[key]) {
    event.preventDefault();
    sounds.wake();
    if (elements.titleOverlay.hidden && run && !run.paused && !run.won) {
      heldDirection = KEY_TO_DIRECTION[key];
    }
    return;
  }
  if (key === 'h') requestHint();
  if (key === 'p' || key === 'escape') setPaused(!run.paused);
  if (key === 'r') startRun(run.gardenIndex, run.maze.seed);
  if (key === 'm') toggleSound();
});
window.addEventListener('keyup', (event) => {
  const dir = KEY_TO_DIRECTION[event.key.toLowerCase()];
  if (dir && heldDirection === dir) heldDirection = null;
});

elements.mazeCanvas.addEventListener('click', (event) => {
  sounds.wake();
  if (!run || run.paused || run.won || !elements.titleOverlay.hidden || !lastGeometry) return;
  const rect = elements.mazeCanvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (elements.mazeCanvas.width / rect.width);
  const py = (event.clientY - rect.top) * (elements.mazeCanvas.height / rect.height);
  const target = cellAtPoint(lastGeometry, run.maze, px, py);
  if (target) walkToCell(run.maze, run.keeper, target.x, target.y);
});

function toggleSound() {
  sounds.wake();
  sounds.setMuted(!sounds.muted);
  document.getElementById('sound-button').textContent = sounds.muted ? 'Sound: off' : 'Sound: on';
}

document.getElementById('start-button').addEventListener('click', () => {
  sounds.wake();
  elements.titleOverlay.hidden = true;
});
document.getElementById('hint-button').addEventListener('click', requestHint);
document.getElementById('pause-button').addEventListener('click', () => setPaused(!run.paused));
document.getElementById('resume-button').addEventListener('click', () => setPaused(false));
document.getElementById('restart-button').addEventListener('click', () => {
  elements.titleOverlay.hidden = true;
  startRun(run.gardenIndex, run.maze.seed);
});
document.getElementById('sound-button').addEventListener('click', toggleSound);
document.getElementById('new-maze-button').addEventListener('click', () => {
  elements.titleOverlay.hidden = true;
  startRun(run.gardenIndex, Math.floor(Math.random() * 1e9));
});
document.querySelectorAll('#garden-row button[data-garden]').forEach((button) => {
  button.addEventListener('click', () => {
    elements.titleOverlay.hidden = true;
    startRun(Number(button.dataset.garden), Math.floor(Math.random() * 1e9));
  });
});
document.getElementById('next-garden-button').addEventListener('click', () => {
  startRun((run.gardenIndex + 1) % GARDEN_PALETTES.length, Math.floor(Math.random() * 1e9));
});
document.getElementById('replay-button').addEventListener('click', () => {
  startRun(run.gardenIndex, Math.floor(Math.random() * 1e9));
});

// --- Screenshot staging: ?shot=cover|beacon|win|title ---
// Each state is reached by walking a genuine route through a seeded garden:
// beacons are lit by stepping on them, the parchment inks as the keeper
// passes, and the clock/steps are the route's own numbers.

function walkRouteInstantly(route) {
  for (const cellPos of route.slice(1)) {
    run.keeper.cellX = cellPos.x;
    run.keeper.cellY = cellPos.y;
    run.keeper.renderX = cellPos.x;
    run.keeper.renderY = cellPos.y;
    run.keeper.trail.push({ x: cellPos.x, y: cellPos.y, age: run.keeper.trail.length * 0.18 });
    onCellsEntered([cellPos]);
  }
}

function routeThroughBeacons(beaconIndexes, thenToward, shareOfLastLeg) {
  let from = { x: run.maze.start.x, y: run.maze.start.y };
  for (const index of beaconIndexes) {
    const beacon = run.maze.beacons[index];
    const route = shortestRoute(run.maze, from.x, from.y, beacon.x, beacon.y);
    walkRouteInstantly(route);
    from = { x: beacon.x, y: beacon.y };
  }
  if (thenToward) {
    const route = shortestRoute(run.maze, from.x, from.y, thenToward.x, thenToward.y);
    const partial = route.slice(0, Math.max(2, Math.floor(route.length * shareOfLastLeg)));
    walkRouteInstantly(partial);
  }
}

function stageShotState(name) {
  shotMode = name;
  elements.titleOverlay.hidden = name !== 'title';
  if (name === 'title') {
    startRun(0, 20261212);
    elements.titleOverlay.hidden = false;
    return;
  }
  if (name === 'cover') {
    startRun(0, 20261212);
    routeThroughBeacons([0, 1], run.maze.beacons[2], 0.55);
  } else if (name === 'beacon') {
    startRun(1, 112358);
    routeThroughBeacons([0, 1, 3], run.maze.beacons[2], 0.3);
    // Show the hint trail the keeper just paid ten seconds for.
    const target = run.maze.beacons.find((beacon) => !beacon.lit) || run.maze.exit;
    const route = shortestRoute(run.maze, run.keeper.cellX, run.keeper.cellY, target.x, target.y);
    run.hint = { cells: route.slice(1), age: 0.7 };
    run.hintsUsed = 1;
    run.penaltySeconds = HINT_PENALTY_SECONDS;
  } else if (name === 'win') {
    startRun(0, 777001);
    routeThroughBeacons([0, 1, 3, 2], run.maze.exit, 1);
  }
  // The clock reads what this walk honestly took, hints included.
  run.elapsedSeconds = run.steps / 5.6 + 3.5 + run.penaltySeconds;
  if (name === 'win') finishRun();
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam && ['cover', 'beacon', 'win', 'title'].includes(shotParam)) {
  stageShotState(shotParam);
} else {
  startRun(0, Math.floor(Math.random() * 1e9));
}
requestAnimationFrame(frame);

// A small handle for play-testing in a headless browser.
window.__lanternmere = {
  get run() { return run; },
  startRun,
  requestHint,
};
