// hud-and-map.js — the timed, counted run, and the map that fills as you go.
//
// The parchment map is the heart of Lanternmere's memory: ink only appears
// on cells the lantern has actually reached, so a half-filled map tells the
// story of the run so far. The HUD keeps the clock, the step count, the
// beacons and the mapped share in view at all times.

// mm:ss.t — tenths matter when a grade hangs on them.
export function formatRunTime(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function mappedShare(maze, explored) {
  return explored.size / (maze.cols * maze.rows);
}

// Grades compare the run against the garden's par (the shortest honest
// route visiting every beacon and the gate). S is a keeper's masterclass.
export function gradeRun(maze, elapsedSeconds, steps) {
  const parSeconds = maze.parSteps / 5.6;
  const timeRatio = elapsedSeconds / Math.max(1, parSeconds);
  const stepRatio = steps / Math.max(1, maze.parSteps);
  const score = timeRatio * 0.65 + stepRatio * 0.35;
  if (score <= 1.45) return 'S';
  if (score <= 1.95) return 'A';
  if (score <= 2.7) return 'B';
  return 'C';
}

export const GRADE_NOTES = {
  S: 'A masterclass. The hedges barely saw you pass.',
  A: 'Swift and sure-footed — the beacons lit like a row of candles.',
  B: 'Out before dark, with a few wrong turns for the story.',
  C: 'The gate opened, and that is what the night asked. Walk it again?',
};

// Ink the explored part of the garden onto parchment: paths as pale lanes,
// hedges as brown strokes, beacons as amber stars, the gate as a flag.
// Unexplored ground stays blank parchment — that blankness is the point.
export function drawParchmentMap(ctx, maze, explored, keeper, gateOpen) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  ctx.clearRect(0, 0, width, height);
  const margin = 12;
  const cell = Math.min((width - margin * 2) / maze.cols, (height - margin * 2) / maze.rows);
  const originX = (width - cell * maze.cols) / 2;
  const originY = (height - cell * maze.rows) / 2;

  // Faint compass rose in the blank corner, a cartographer's habit.
  ctx.strokeStyle = 'rgba(122,90,36,0.4)';
  ctx.lineWidth = 1;
  const roseX = width - 26;
  const roseY = 24;
  ctx.beginPath();
  ctx.moveTo(roseX, roseY - 11);
  ctx.lineTo(roseX + 3, roseY);
  ctx.lineTo(roseX, roseY + 11);
  ctx.lineTo(roseX - 3, roseY);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(122,90,36,0.75)';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', roseX, roseY - 14);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(y * maze.cols + x)) continue;
      const px = originX + x * cell;
      const py = originY + y * cell;
      ctx.fillStyle = 'rgba(255,248,222,0.85)';
      ctx.fillRect(px, py, cell, cell);
      const walls = maze.walls[y * maze.cols + x];
      ctx.strokeStyle = '#6b4a14';
      ctx.lineWidth = Math.max(1.6, cell * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      ctx.stroke();
    }
  }

  const marker = (cellPos, draw) => {
    if (!explored.has(cellPos.y * maze.cols + cellPos.x)) return;
    draw(originX + (cellPos.x + 0.5) * cell, originY + (cellPos.y + 0.5) * cell);
  };

  // Beacons: hollow star while dark, filled amber once lit.
  for (const beacon of maze.beacons) {
    marker(beacon, (px, py) => {
      ctx.font = `${Math.max(11, cell * 0.95)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = beacon.lit ? '#d97c06' : 'rgba(122,90,36,0.65)';
      ctx.fillText(beacon.lit ? '✦' : '✧', px, py + 1);
    });
  }

  // The exit gate as a little flag; gold once unchained.
  marker(maze.exit, (px, py) => {
    ctx.strokeStyle = '#6b4a14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.18, py + cell * 0.34);
    ctx.lineTo(px - cell * 0.18, py - cell * 0.38);
    ctx.stroke();
    ctx.fillStyle = gateOpen ? '#d97c06' : '#8a6a3a';
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.18, py - cell * 0.38);
    ctx.lineTo(px + cell * 0.36, py - cell * 0.2);
    ctx.lineTo(px - cell * 0.18, py - cell * 0.02);
    ctx.closePath();
    ctx.fill();
  });

  // The keeper, a teal dot with a lantern halo, always inked.
  const keeperX = originX + (keeper.renderX + 0.5) * cell;
  const keeperY = originY + (keeper.renderY + 0.5) * cell;
  ctx.fillStyle = 'rgba(255,176,64,0.45)';
  ctx.beginPath();
  ctx.arc(keeperX, keeperY, cell * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f5f5b';
  ctx.beginPath();
  ctx.arc(keeperX, keeperY, Math.max(3, cell * 0.26), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';
}

// Push the run's numbers into the HUD. Called every frame; cheap text sets.
export function updateHud(elements, run) {
  elements.timer.textContent = formatRunTime(run.elapsedSeconds);
  elements.steps.textContent = String(run.steps);
  elements.mapped.textContent = `${Math.round(mappedShare(run.maze, run.explored) * 100)}%`;
  const lit = run.maze.beacons.filter((beacon) => beacon.lit).length;
  elements.beaconIcons.innerHTML = run.maze.beacons
    .map((beacon) => `<span class="${beacon.lit ? 'lit' : 'unlit'}">${beacon.lit ? '✦' : '✧'}</span>`)
    .join('');
  elements.objective.textContent = run.won
    ? 'Out before dark. Every beacon burning, the gate wide behind you.'
    : lit < run.maze.beacons.length
      ? `Light the ${run.maze.beacons.length} dusk beacons to unchain the exit gate — ${lit} burning, ${run.maze.beacons.length - lit} still dark.`
      : 'All four beacons burn — the exit gate is unchained. Run for the gold light!';
}
