// maze-generation.js — seeded hedge-maze generation for Lanternmere.
//
// A recursive-backtracker carves the corridors, then a "braid" pass knocks
// through some dead-end walls so the maze has loops: a wrong turn costs time
// but rarely traps you. Everything is driven by a seeded RNG, so a garden
// can be replayed exactly (and screenshots can stage a real, fixed run).

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

// Small, fast, seedable RNG (mulberry32). Same seed, same garden, forever.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic per-cell hash in [0,1): drives stone tint, water glints and
// hedge speckle so decoration never flickers between frames.
export function cellHash(x, y, salt) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function insideMaze(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Can the keeper step from (x,y) in direction dir? Walls are stored per cell
// as [north, east, south, west] booleans, kept symmetric on both sides.
export function canStep(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!insideMaze(maze, nx, ny)) return false;
  return !maze.walls[cellIndex(maze, x, y)][dir.wall];
}

function carvePassage(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)][dir.wall] = false;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)][dir.opposite] = false;
}

// Recursive backtracker: depth-first carving with an explicit stack.
function carveCorridors(maze, random) {
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRECTIONS.filter((dir) => {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      return insideMaze(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    carvePassage(maze, current.x, current.y, dir);
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

// Braid pass: open a share of dead ends into loops. Harder gardens braid
// less, so their dead ends bite more.
function braidDeadEnds(maze, random, braidShare) {
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[cellIndex(maze, x, y)];
      const wallCount = walls.filter(Boolean).length;
      if (wallCount !== 3 || random() > braidShare) continue;
      const closed = DIRECTIONS.filter((dir) =>
        walls[dir.wall] && insideMaze(maze, x + dir.dx, y + dir.dy));
      if (closed.length > 0) {
        carvePassage(maze, x, y, closed[Math.floor(random() * closed.length)]);
      }
    }
  }
}

// Breadth-first distances (and optionally parents) from a start cell.
// The workhorse behind beacon placement, click-to-walk and hint trails.
export function breadthFirstSearch(maze, startX, startY) {
  const distance = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, startX, startY)];
  distance[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % maze.cols;
    const y = Math.floor(index / maze.cols);
    for (const dir of DIRECTIONS) {
      if (!canStep(maze, x, y, dir)) continue;
      const next = cellIndex(maze, x + dir.dx, y + dir.dy);
      if (distance[next] !== -1) continue;
      distance[next] = distance[index] + 1;
      parent[next] = index;
      queue.push(next);
    }
  }
  return { distance, parent };
}

// Rebuild the cell-by-cell route a BFS parent map implies.
export function routeFromParents(maze, parent, targetX, targetY) {
  const route = [];
  let index = cellIndex(maze, targetX, targetY);
  while (index !== -1) {
    route.push({ x: index % maze.cols, y: Math.floor(index / maze.cols) });
    index = parent[index];
  }
  return route.reverse();
}

export function shortestRoute(maze, fromX, fromY, toX, toY) {
  const { distance, parent } = breadthFirstSearch(maze, fromX, fromY);
  if (distance[cellIndex(maze, toX, toY)] === -1) return null;
  return routeFromParents(maze, parent, toX, toY);
}

// Place the exit at the far end of the longest walk from the start, and the
// four beacons spread into the far quadrants, so lighting them all means
// genuinely crossing the garden instead of hugging one corner.
function placeExitAndBeacons(maze, random) {
  const fromStart = breadthFirstSearch(maze, maze.start.x, maze.start.y);
  let exit = { x: maze.cols - 1, y: maze.rows - 1 };
  let bestDistance = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = fromStart.distance[cellIndex(maze, x, y)];
      if (d > bestDistance) { bestDistance = d; exit = { x, y }; }
    }
  }
  maze.exit = exit;
  maze.parSteps = bestDistance;

  const quadrants = [
    { x0: 0.55, x1: 1, y0: 0, y1: 0.45 },
    { x0: 0, x1: 0.45, y0: 0.55, y1: 1 },
    { x0: 0.45, x1: 1, y0: 0.45, y1: 1 },
    { x0: 0.25, x1: 0.75, y0: 0.1, y1: 0.6 },
  ];
  maze.beacons = quadrants.map((q) => {
    let chosen = null;
    let chosenScore = -1;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (x < q.x0 * maze.cols || x >= q.x1 * maze.cols) continue;
        if (y < q.y0 * maze.rows || y >= q.y1 * maze.rows) continue;
        if ((x === maze.start.x && y === maze.start.y) || (x === exit.x && y === exit.y)) continue;
        const d = fromStart.distance[cellIndex(maze, x, y)];
        const score = d + random() * maze.cols * 0.35;
        if (score > chosenScore) { chosenScore = score; chosen = { x, y, lit: false }; }
      }
    }
    return chosen;
  }).filter(Boolean);
  // Par for grading: exit walk plus a detour allowance per beacon.
  maze.parSteps += maze.beacons.length * Math.round(maze.cols * 0.9);
}

// Build one garden: corridors, loops, exit, beacons. Pure and seeded.
export function generateMaze(cols, rows, seed, braidShare) {
  const random = makeSeededRandom(seed);
  const maze = {
    cols,
    rows,
    seed,
    walls: Array.from({ length: cols * rows }, () => [true, true, true, true]),
    start: { x: 0, y: 0 },
    exit: null,
    beacons: [],
    parSteps: 0,
  };
  carveCorridors(maze, random);
  braidDeadEnds(maze, random, braidShare);
  placeExitAndBeacons(maze, random);
  return maze;
}
