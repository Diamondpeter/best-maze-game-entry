// lantern-rendering.js — painting Lanternmere on canvas.
//
// Everything is drawn, nothing is loaded: layered hedge walls with speckle,
// pale wet stone, flooded channels that catch the light, stone braziers,
// a chained-or-glowing exit gate, fireflies, and the keeper's warm lantern
// glow pushing back the dusk. Decoration is hash-seeded per cell, so the
// garden looks hand-placed yet never flickers between frames.

import { cellHash } from './maze-generation.js';

// The three gardens: same maze bones, three dusks.
export const GARDEN_PALETTES = [
  {
    name: 'Garden I — Violet Dusk', cols: 15, rows: 11, braid: 0.55,
    skyTop: '#241847', skyBottom: '#14283a',
    hedgeDark: '#173d24', hedgeMid: '#256b38', hedgeLight: '#4da35c',
    stoneA: '#b8ab90', stoneB: '#a39477', water: '#2e6f8e', accent: '#ffb340',
  },
  {
    name: 'Garden II — Teal Night', cols: 19, rows: 13, braid: 0.4,
    skyTop: '#0d2b33', skyBottom: '#0a1f2e',
    hedgeDark: '#12382e', hedgeMid: '#1d5c46', hedgeLight: '#3f9a72',
    stoneA: '#a9b0a0', stoneB: '#8f978a', water: '#1f7a8c', accent: '#ffd166',
  },
  {
    name: 'Garden III — Ember Autumn', cols: 23, rows: 15, braid: 0.28,
    skyTop: '#33182e', skyBottom: '#241a30',
    hedgeDark: '#2e3316', hedgeMid: '#4d5c22', hedgeLight: '#8a9a3d',
    stoneA: '#c0a184', stoneB: '#a8886c', water: '#38618a', accent: '#ff9a3d',
  },
];

// Where the maze sits inside the canvas; shared with click handling.
export function mazeGeometry(canvasWidth, canvasHeight, maze) {
  const margin = 26;
  const cell = Math.floor(Math.min(
    (canvasWidth - margin * 2) / maze.cols,
    (canvasHeight - margin * 2) / maze.rows));
  return {
    cell,
    originX: Math.round((canvasWidth - cell * maze.cols) / 2),
    originY: Math.round((canvasHeight - cell * maze.rows) / 2),
  };
}

export function cellAtPoint(geometry, maze, px, py) {
  const x = Math.floor((px - geometry.originX) / geometry.cell);
  const y = Math.floor((py - geometry.originY) / geometry.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function cellCentre(geometry, x, y) {
  return {
    px: geometry.originX + (x + 0.5) * geometry.cell,
    py: geometry.originY + (y + 0.5) * geometry.cell,
  };
}

function drawDuskSky(ctx, width, height, palette, timeSeconds) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  // Early stars and a low moon in the top-right.
  for (let i = 0; i < 90; i++) {
    const sx = cellHash(i, 7, 31) * width;
    const sy = cellHash(i, 13, 37) * height * 0.5;
    const twinkle = 0.35 + 0.4 * Math.abs(Math.sin(timeSeconds * 0.7 + i));
    ctx.fillStyle = `rgba(255,244,214,${twinkle.toFixed(3)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  const moonGlow = ctx.createRadialGradient(width - 74, 58, 6, width - 74, 58, 92);
  moonGlow.addColorStop(0, 'rgba(255,240,200,0.85)');
  moonGlow.addColorStop(0.25, 'rgba(255,240,200,0.28)');
  moonGlow.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(width - 180, 0, 180, 170);
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath();
  ctx.arc(width - 74, 58, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(210,190,160,0.5)';
  ctx.beginPath();
  ctx.arc(width - 80, 52, 4, 0, Math.PI * 2);
  ctx.arc(width - 66, 64, 3, 0, Math.PI * 2);
  ctx.fill();
}

// Pale stone slabs, some flooded: the mere water glints in the channels.
function drawStonePaths(ctx, maze, geometry, palette, explored) {
  const { cell } = geometry;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = geometry.originX + x * cell;
      const py = geometry.originY + y * cell;
      const tint = cellHash(x, y, 3);
      ctx.fillStyle = tint > 0.5 ? palette.stoneA : palette.stoneB;
      ctx.fillRect(px, py, cell, cell);
      // Slab seams and a worn centre stone.
      ctx.strokeStyle = 'rgba(60,48,32,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
      ctx.fillStyle = `rgba(255,250,235,${(0.05 + tint * 0.08).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px + cell / 2, py + cell / 2, cell * 0.3, cell * 0.22, tint, 0, Math.PI * 2);
      ctx.fill();
      if (cellHash(x, y, 11) < 0.17) {
        // A flooded channel across the slab, catching a line of light.
        ctx.globalAlpha = 0.82;
        ctx.fillStyle = palette.water;
        ctx.beginPath();
        ctx.ellipse(px + cell / 2, py + cell * 0.62, cell * 0.42, cell * 0.15,
          (cellHash(x, y, 12) - 0.5) * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(190,235,255,0.75)';
        ctx.lineWidth = Math.max(1.5, cell * 0.045);
        ctx.beginPath();
        ctx.moveTo(px + cell * 0.24, py + cell * 0.58);
        ctx.quadraticCurveTo(px + cell * 0.5, py + cell * 0.5, px + cell * 0.76, py + cell * 0.6);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!explored.has(y * maze.cols + x)) {
        ctx.fillStyle = 'rgba(16,12,40,0.20)';
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }
}

// One hedge segment: soft shadow, dark body, lit top growth, leaf speckle.
function drawHedgeSegment(ctx, x1, y1, x2, y2, thickness, palette, seedX, seedY) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(4,10,8,0.45)';
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1 + 3, y1 + 5);
  ctx.lineTo(x2 + 3, y2 + 5);
  ctx.stroke();
  ctx.strokeStyle = palette.hedgeDark;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = palette.hedgeMid;
  ctx.lineWidth = thickness * 0.72;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - thickness * 0.08);
  ctx.lineTo(x2, y2 - thickness * 0.08);
  ctx.stroke();
  // Leaf clusters: little lit arcs scattered along the segment.
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const t = (i + cellHash(seedX, seedY, 40 + i)) / steps;
    const lx = x1 + (x2 - x1) * t + (cellHash(seedX, seedY, 50 + i) - 0.5) * thickness * 0.5;
    const ly = y1 + (y2 - y1) * t - thickness * 0.16
      + (cellHash(seedX, seedY, 60 + i) - 0.5) * thickness * 0.3;
    ctx.fillStyle = i % 3 === 0 ? palette.hedgeLight : palette.hedgeMid;
    ctx.globalAlpha = 0.55 + cellHash(seedX, seedY, 80 + i) * 0.45;
    ctx.beginPath();
    ctx.arc(lx, ly, thickness * (0.09 + cellHash(seedX, seedY, 70 + i) * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHedges(ctx, maze, geometry, palette) {
  const { cell, originX, originY } = geometry;
  const thickness = Math.max(9, cell * 0.34);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[y * maze.cols + x];
      const left = originX + x * cell;
      const top = originY + y * cell;
      if (walls[0]) drawHedgeSegment(ctx, left, top, left + cell, top, thickness, palette, x, y * 3);
      if (walls[3]) drawHedgeSegment(ctx, left, top, left, top + cell, thickness, palette, x * 3, y);
      if (y === maze.rows - 1 && walls[2]) {
        drawHedgeSegment(ctx, left, top + cell, left + cell, top + cell, thickness, palette, x, y * 3 + 1);
      }
      if (x === maze.cols - 1 && walls[1]) {
        drawHedgeSegment(ctx, left + cell, top, left + cell, top + cell, thickness, palette, x * 3 + 1, y);
      }
    }
  }
}

// A stone brazier. Unlit: grey bowl, one ember, a pulsing ring so it reads
// as "worth finding". Lit: layered flame and a pool of warm light.
function drawBeacon(ctx, geometry, beacon, palette, timeSeconds) {
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, beacon.x, beacon.y);
  const s = cell / 48;
  if (beacon.lit) {
    const glow = ctx.createRadialGradient(px, py - 8 * s, 2, px, py - 8 * s, cell * 1.5);
    glow.addColorStop(0, 'rgba(255,176,64,0.5)');
    glow.addColorStop(1, 'rgba(255,140,30,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - cell * 1.5, py - cell * 1.7, cell * 3, cell * 3);
  } else {
    const pulse = 0.5 + 0.3 * Math.sin(timeSeconds * 2.4 + beacon.x);
    ctx.strokeStyle = `rgba(255,196,96,${pulse.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Pillar and bowl.
  ctx.fillStyle = '#5d5648';
  ctx.fillRect(px - 3.5 * s, py - 2 * s, 7 * s, 15 * s);
  ctx.fillStyle = '#7a7260';
  ctx.beginPath();
  ctx.moveTo(px - 13 * s, py - 10 * s);
  ctx.lineTo(px + 13 * s, py - 10 * s);
  ctx.lineTo(px + 7 * s, py - 1 * s);
  ctx.lineTo(px - 7 * s, py - 1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#948b74';
  ctx.fillRect(px - 13 * s, py - 13 * s, 26 * s, 4 * s);
  if (beacon.lit) {
    const flicker = Math.sin(timeSeconds * 9 + beacon.x * 2.7) * 2.2 * s;
    const flame = (halfWidth, height, colour, lean) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(px - halfWidth, py - 12 * s);
      ctx.quadraticCurveTo(px - halfWidth * 0.4, py - 12 * s - height * 0.55,
        px + lean, py - 12 * s - height);
      ctx.quadraticCurveTo(px + halfWidth * 0.4, py - 12 * s - height * 0.55,
        px + halfWidth, py - 12 * s);
      ctx.closePath();
      ctx.fill();
    };
    flame(9 * s, 26 * s, '#ff7a1a', flicker);
    flame(6 * s, 19 * s, '#ffb340', flicker * 0.7);
    flame(3.2 * s, 12 * s, '#ffe9a8', flicker * 0.4);
  } else {
    ctx.fillStyle = '#3a3428';
    ctx.beginPath();
    ctx.ellipse(px, py - 12 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(px, py - 13 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The exit gate: a stone arch with a plank door. Chained and grey while any
// beacon is dark; spilling gold light once all four burn.
function drawExitGate(ctx, geometry, maze, gateOpen, timeSeconds) {
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, maze.exit.x, maze.exit.y);
  const s = cell / 48;
  if (gateOpen) {
    const spill = ctx.createRadialGradient(px, py, 4, px, py, cell * 1.9);
    spill.addColorStop(0, 'rgba(255,205,92,0.65)');
    spill.addColorStop(1, 'rgba(255,170,40,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(px - cell * 2, py - cell * 2, cell * 4, cell * 4);
  }
  // Arch posts and lintel.
  ctx.fillStyle = gateOpen ? '#8a7a58' : '#5f5a52';
  ctx.fillRect(px - 16 * s, py - 14 * s, 7 * s, 30 * s);
  ctx.fillRect(px + 9 * s, py - 14 * s, 7 * s, 30 * s);
  ctx.beginPath();
  ctx.arc(px, py - 13 * s, 16 * s, Math.PI, 0);
  ctx.lineWidth = 7 * s;
  ctx.strokeStyle = gateOpen ? '#9a885f' : '#6a655c';
  ctx.stroke();
  // Door: glowing gap when open, dark planks when shut.
  if (gateOpen) {
    const doorGlow = ctx.createLinearGradient(px, py - 26 * s, px, py + 16 * s);
    doorGlow.addColorStop(0, '#fff3c4');
    doorGlow.addColorStop(1, '#ffb340');
    ctx.fillStyle = doorGlow;
    ctx.fillRect(px - 9 * s, py - 24 * s, 18 * s, 40 * s);
  } else {
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(px - 9 * s, py - 24 * s, 18 * s, 40 * s);
    ctx.strokeStyle = 'rgba(20,12,6,0.7)';
    ctx.lineWidth = 1.4 * s;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 6 * s, py - 24 * s);
      ctx.lineTo(px + i * 6 * s, py + 16 * s);
      ctx.stroke();
    }
    // Chains crossed over the door, padlock at the crossing.
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 2.6 * s;
    ctx.setLineDash([4 * s, 3 * s]);
    ctx.beginPath();
    ctx.moveTo(px - 13 * s, py - 18 * s);
    ctx.lineTo(px + 13 * s, py + 10 * s);
    ctx.moveTo(px + 13 * s, py - 18 * s);
    ctx.lineTo(px - 13 * s, py + 10 * s);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#d8b34a';
    ctx.fillRect(px - 5 * s, py - 8 * s, 10 * s, 9 * s);
    ctx.strokeStyle = '#d8b34a';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(px, py - 8 * s, 4 * s, Math.PI, 0);
    ctx.stroke();
  }
  // A small EXIT plaque so the way out reads at a glance, even shrunk.
  ctx.font = `bold ${Math.max(9, 11 * s)}px Georgia, serif`;
  ctx.textAlign = 'center';
  const labelY = py - 34 * s;
  ctx.fillStyle = 'rgba(20,14,36,0.78)';
  const labelWidth = ctx.measureText('EXIT').width + 12;
  ctx.beginPath();
  ctx.roundRect(px - labelWidth / 2, labelY - 12 * s, labelWidth, 16 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = gateOpen ? '#ffd98a' : '#cfc4e8';
  ctx.fillText('EXIT', px, labelY);
}

function drawHintTrail(ctx, geometry, hint) {
  if (!hint || hint.cells.length === 0) return;
  const fade = Math.max(0, 1 - hint.age / 4.5);
  hint.cells.forEach((cellPos, i) => {
    const { px, py } = cellCentre(geometry, cellPos.x, cellPos.y);
    const pulse = 0.65 + 0.35 * Math.sin(hint.age * 6 - i * 0.7);
    ctx.fillStyle = `rgba(255,196,64,${(0.95 * fade * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, geometry.cell * 0.17), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(146,96,20,${(0.8 * fade).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function drawFootprints(ctx, geometry, keeper) {
  for (const print of keeper.trail) {
    const { px, py } = cellCentre(geometry, print.x, print.y);
    const alpha = Math.max(0, 0.4 * (1 - print.age / 6));
    ctx.fillStyle = `rgba(255,240,205,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(px, py + geometry.cell * 0.18, geometry.cell * 0.13, geometry.cell * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The keeper: teal cloak, hood, a face warmed by the lantern they carry.
function drawKeeper(ctx, geometry, keeper, timeSeconds) {
  const { cell } = geometry;
  const centre = cellCentre(geometry, keeper.renderX, keeper.renderY);
  let px = centre.px;
  const bob = Math.abs(Math.sin(keeper.bobPhase)) * cell * 0.045;
  let py = centre.py - bob;
  if (keeper.bumpShake > 0) {
    px += Math.sin(timeSeconds * 70) * keeper.bumpShake * 9;
  }
  const s = cell / 48;
  // Ground shadow.
  ctx.fillStyle = 'rgba(6,8,18,0.4)';
  ctx.beginPath();
  ctx.ellipse(px, centre.py + 15 * s, 13 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak: a bell shape swaying with the walk cycle.
  const sway = Math.sin(keeper.bobPhase) * 2.4 * s;
  ctx.fillStyle = '#1f5f5b';
  ctx.beginPath();
  ctx.moveTo(px, py - 16 * s);
  ctx.quadraticCurveTo(px + 13 * s, py - 6 * s, px + 12 * s + sway, py + 15 * s);
  ctx.quadraticCurveTo(px, py + 19 * s, px - 12 * s + sway, py + 15 * s);
  ctx.quadraticCurveTo(px - 13 * s, py - 6 * s, px, py - 16 * s);
  ctx.fill();
  ctx.fillStyle = '#2a7a72';
  ctx.beginPath();
  ctx.moveTo(px, py - 16 * s);
  ctx.quadraticCurveTo(px + 8 * s, py - 4 * s, px + 6 * s + sway, py + 14 * s);
  ctx.quadraticCurveTo(px, py + 16 * s, px - 6 * s + sway, py + 14 * s);
  ctx.quadraticCurveTo(px - 8 * s, py - 4 * s, px, py - 16 * s);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#174a47';
  ctx.beginPath();
  ctx.arc(px, py - 14 * s, 9.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c894';
  ctx.beginPath();
  ctx.arc(px, py - 12.5 * s, 6.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  const lookX = keeper.facing === 'east' ? 2 : keeper.facing === 'west' ? -2 : 0;
  ctx.beginPath();
  ctx.arc(px - 2.4 * s + lookX * s, py - 13 * s, 1.1 * s, 0, Math.PI * 2);
  ctx.arc(px + 2.4 * s + lookX * s, py - 13 * s, 1.1 * s, 0, Math.PI * 2);
  ctx.fill();
  // Scarf in beacon-amber, the keeper's one bright thing besides the lamp.
  ctx.fillStyle = '#e8862a';
  ctx.beginPath();
  ctx.ellipse(px, py - 5.5 * s, 7.5 * s, 3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the facing side.
  const side = keeper.facing === 'west' ? -1 : 1;
  const lanternX = px + side * 14 * s;
  const lanternY = py + 2 * s + Math.sin(keeper.bobPhase * 0.9) * 1.6 * s;
  ctx.strokeStyle = '#2c2c34';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(px + side * 7 * s, py - 2 * s);
  ctx.lineTo(lanternX, lanternY - 6 * s);
  ctx.stroke();
  ctx.fillStyle = '#33333e';
  ctx.fillRect(lanternX - 5 * s, lanternY - 7 * s, 10 * s, 14 * s);
  const flameGlow = ctx.createRadialGradient(lanternX, lanternY, 1, lanternX, lanternY, 16 * s);
  flameGlow.addColorStop(0, 'rgba(255,236,170,0.95)');
  flameGlow.addColorStop(0.4, 'rgba(255,190,80,0.55)');
  flameGlow.addColorStop(1, 'rgba(255,160,50,0)');
  ctx.fillStyle = flameGlow;
  ctx.fillRect(lanternX - 16 * s, lanternY - 16 * s, 32 * s, 32 * s);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(lanternX - 3 * s, lanternY - 4.5 * s, 6 * s, 9 * s);
}

function drawFireflies(ctx, width, height, timeSeconds) {
  for (let i = 0; i < 26; i++) {
    const baseX = cellHash(i, 21, 41) * width;
    const baseY = cellHash(i, 23, 43) * height;
    const fx = baseX + Math.sin(timeSeconds * 0.35 + i * 1.7) * 26;
    const fy = baseY + Math.cos(timeSeconds * 0.28 + i * 2.3) * 18;
    const glow = 0.25 + 0.55 * Math.abs(Math.sin(timeSeconds * 1.3 + i * 2.1));
    ctx.fillStyle = `rgba(255,226,140,${glow.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The full scene, back to front. `view` carries everything the frame needs.
export function drawMazeScene(ctx, view) {
  const { width, height, maze, keeper, palette, explored, hint, gateOpen, timeSeconds } = view;
  const geometry = mazeGeometry(width, height, maze);
  drawDuskSky(ctx, width, height, palette, timeSeconds);
  drawStonePaths(ctx, maze, geometry, palette, explored);
  drawFootprints(ctx, geometry, keeper);
  drawHedges(ctx, maze, geometry, palette);
  drawHintTrail(ctx, geometry, hint);
  for (const beacon of maze.beacons) drawBeacon(ctx, geometry, beacon, palette, timeSeconds);
  drawExitGate(ctx, geometry, maze, gateOpen, timeSeconds);
  drawKeeper(ctx, geometry, keeper, timeSeconds);

  // Dusk closes in beyond the lantern, but the garden stays readable:
  // you can always see the maze, you just cannot map it from afar.
  const keeperCentre = cellCentre(geometry, keeper.renderX, keeper.renderY);
  const darkness = ctx.createRadialGradient(
    keeperCentre.px, keeperCentre.py, geometry.cell * 2.1,
    keeperCentre.px, keeperCentre.py, geometry.cell * 7.5);
  darkness.addColorStop(0, 'rgba(10,8,30,0)');
  darkness.addColorStop(1, 'rgba(10,8,30,0.42)');
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, width, height);
  // And the lantern's own warm pool on top of the dark.
  const warmth = ctx.createRadialGradient(
    keeperCentre.px, keeperCentre.py, 4,
    keeperCentre.px, keeperCentre.py, geometry.cell * 2.6);
  warmth.addColorStop(0, 'rgba(255,196,96,0.34)');
  warmth.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = warmth;
  ctx.fillRect(0, 0, width, height);
  drawFireflies(ctx, width, height, timeSeconds);
  return geometry;
}
