// keeper-movement.js — how the lantern-keeper walks Lanternmere.
//
// Movement is cell-to-cell but rendered smoothly: the keeper glides between
// cell centres at a steady pace, whether the route came from held keys or
// from clicking a stone path (which pathfinds with the same BFS the hint
// trail uses). Every cell entered is reported back so the run can count
// steps, ink the parchment map and light beacons.

import { canStep, shortestRoute } from './maze-generation.js';

export const KEEPER_SPEED_CELLS_PER_SECOND = 5.6;

export function createKeeper(start) {
  return {
    cellX: start.x,
    cellY: start.y,
    renderX: start.x,
    renderY: start.y,
    route: [],            // cells still to walk into, nearest first
    facing: 'east',
    bobPhase: 0,          // walk-cycle phase for the cloak sway
    bumpShake: 0,         // seconds of hedge-bump shake left to render
    trail: [],            // recent cells, fading footprints on wet stone
  };
}

export function keeperIsIdle(keeper) {
  return keeper.route.length === 0;
}

// One keyboard step. Returns 'stepped', 'blocked' (hedge in the way) or
// 'busy' (mid-glide; the caller retries next frame while the key is held).
export function tryKeyboardStep(maze, keeper, dir) {
  if (!keeperIsIdle(keeper)) return 'busy';
  keeper.facing = dir.name;
  if (!canStep(maze, keeper.cellX, keeper.cellY, dir)) {
    keeper.bumpShake = 0.22;
    return 'blocked';
  }
  keeper.route = [{ x: keeper.cellX + dir.dx, y: keeper.cellY + dir.dy }];
  return 'stepped';
}

// Click-to-walk: pathfind from the keeper's cell to the clicked cell and
// queue the whole route. Clicking again re-routes from wherever you are.
export function walkToCell(maze, keeper, targetX, targetY) {
  const route = shortestRoute(maze, keeper.cellX, keeper.cellY, targetX, targetY);
  if (!route || route.length < 2) return false;
  keeper.route = route.slice(1);
  return true;
}

export function stopKeeper(keeper) {
  keeper.route = [];
}

// Advance the glide by dt seconds. Returns the list of cells entered during
// this tick (usually zero or one) so the caller can count and react.
export function advanceKeeper(keeper, dt) {
  const entered = [];
  if (keeper.bumpShake > 0) keeper.bumpShake = Math.max(0, keeper.bumpShake - dt);
  let travel = KEEPER_SPEED_CELLS_PER_SECOND * dt;
  while (travel > 0 && keeper.route.length > 0) {
    const target = keeper.route[0];
    const dx = target.x - keeper.renderX;
    const dy = target.y - keeper.renderY;
    const distance = Math.hypot(dx, dy);
    if (distance <= travel) {
      keeper.renderX = target.x;
      keeper.renderY = target.y;
      keeper.cellX = target.x;
      keeper.cellY = target.y;
      keeper.route.shift();
      entered.push({ x: target.x, y: target.y });
      keeper.trail.push({ x: target.x, y: target.y, age: 0 });
      if (keeper.trail.length > 26) keeper.trail.shift();
      travel -= distance;
    } else {
      keeper.renderX += (dx / distance) * travel;
      keeper.renderY += (dy / distance) * travel;
      keeper.facing = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'east' : 'west')
        : (dy > 0 ? 'south' : 'north');
      travel = 0;
    }
    keeper.bobPhase += dt * 11;
  }
  for (const footprint of keeper.trail) footprint.age += dt;
  keeper.trail = keeper.trail.filter((footprint) => footprint.age < 6);
  return entered;
}
