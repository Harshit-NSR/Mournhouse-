import { DoorState, FloorIndex, GridNode, TileType } from './types';
import {
  NUM_FLOORS,
  STAIR01_X1,
  STAIR01_X2,
  STAIR12_X1,
  STAIR12_X2,
  STAIR23_X1,
  STAIR23_X2,
  STAIR_Z_MAX,
  STAIR_Z_MIN,
  isStair01,
  isStair12,
  isStair23,
  isStairCoordOnFloor,
} from './map';

export function isWalkableForPlayer(
  floors: TileType[][][],
  doors: Record<string, DoorState>,
  floor: FloorIndex,
  x: number,
  z: number,
  crouching = false
): boolean {
  const grid = floors[floor];
  if (!grid || z < 0 || z >= grid.length || x < 0 || x >= grid[0].length) return false;
  const tile = grid[z][x];
  if (tile === 0 || tile === 11) return true;
  if (tile === 13) return crouching;
  if (tile === 7) {
    const door = doors[`${floor}:${x},${z}`];
    return Boolean(door && door.open);
  }
  return false;
}

export function isWalkableForEntity(
  floors: TileType[][][],
  floor: FloorIndex,
  x: number,
  z: number
): boolean {
  const grid = floors[floor];
  if (!grid || z < 0 || z >= grid.length || x < 0 || x >= grid[0].length) return false;
  const tile = grid[z][x];
  // Granny cannot stand inside low crawlspace passages (tile 13)
  return tile === 0 || tile === 7 || tile === 11;
}

export function isOpaqueTile(
  floors: TileType[][][],
  doors: Record<string, DoorState>,
  floor: FloorIndex,
  x: number,
  z: number
): boolean {
  const grid = floors[floor];
  if (!grid || z < 0 || z >= grid.length || x < 0 || x >= grid[0].length) return true;
  const tile = grid[z][x];
  if (tile === 0 || tile === 10 || tile === 11 || tile === 13) return false;
  if (tile === 7) {
    const door = doors[`${floor}:${x},${z}`];
    return !(door && door.openAmount > 0.55);
  }
  return true;
}

const DIRS: Array<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// Full 3D 4-Floor BFS pathfinding with physically accurate stair end-to-end transitions!
// Going UP enters stair south (STAIR_Z_MAX) and exits north (STAIR_Z_MIN) onto the upper floor.
// Going DOWN enters stair north (STAIR_Z_MIN) and exits south (STAIR_Z_MAX) onto the lower floor.
export function findPathBFS(
  floors: TileType[][][],
  startFloor: FloorIndex,
  startX: number,
  startZ: number,
  goalFloor: FloorIndex,
  goalX: number,
  goalZ: number
): GridNode[] {
  const h = floors[0].length;
  const w = floors[0][0].length;
  const plane = w * h;
  const total = plane * NUM_FLOORS;

  const sx = Math.max(0, Math.min(w - 1, Math.floor(startX)));
  const sz = Math.max(0, Math.min(h - 1, Math.floor(startZ)));
  const gx = Math.max(0, Math.min(w - 1, Math.floor(goalX)));
  const gz = Math.max(0, Math.min(h - 1, Math.floor(goalZ)));

  const startIdx = startFloor * plane + sz * w + sx;
  const goalIdx = goalFloor * plane + gz * w + gx;
  if (startIdx === goalIdx) return [];

  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  let closestIdx = startIdx;
  let closestScore = Infinity;
  let found = false;

  const tryPush = (cur: number, nf: FloorIndex, nx: number, nz: number) => {
    if (!isWalkableForEntity(floors, nf, nx, nz)) return;
    const nIdx = nf * plane + nz * w + nx;
    if (visited[nIdx]) return;
    visited[nIdx] = 1;
    parent[nIdx] = cur;
    queue[tail++] = nIdx;

    const score =
      (nx - gx) * (nx - gx) +
      (nz - gz) * (nz - gz) +
      Math.abs(nf - goalFloor) * 180;
    if (score < closestScore) {
      closestScore = score;
      closestIdx = nIdx;
    }
  };

  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cf = Math.floor(cur / plane) as FloorIndex;
    const rem = cur - cf * plane;
    const cx = rem % w;
    const cz = Math.floor(rem / w);

    const onS01 = isStair01(cx, cz);
    const onS12 = isStair12(cx, cz);
    const onS23 = isStair23(cx, cz);

    for (let i = 0; i < 4; i++) {
      const nx = cx + DIRS[i][0];
      const nz = cz + DIRS[i][1];
      if (onS01 && cf === 0 && cz === STAIR_Z_MIN && nz === STAIR_Z_MIN - 1) continue;
      if (onS01 && cf === 1 && cz === STAIR_Z_MAX && nz === STAIR_Z_MAX + 1) continue;
      if (onS12 && cf === 1 && cz === STAIR_Z_MIN && nz === STAIR_Z_MIN - 1) continue;
      if (onS12 && cf === 2 && cz === STAIR_Z_MAX && nz === STAIR_Z_MAX + 1) continue;
      if (onS23 && cf === 2 && cz === STAIR_Z_MIN && nz === STAIR_Z_MIN - 1) continue;
      if (onS23 && cf === 3 && cz === STAIR_Z_MAX && nz === STAIR_Z_MAX + 1) continue;
      tryPush(cur, cf, nx, nz);
    }

    if (onS01) {
      if (cf === 0 && cz === STAIR_Z_MIN) tryPush(cur, 1, cx, STAIR_Z_MIN - 1);
      if (cf === 1 && cz === STAIR_Z_MAX) tryPush(cur, 0, cx, STAIR_Z_MAX + 1);
      if (goalFloor !== cf && isStair01(gx, gz) && Math.abs(goalFloor - cf) === 1 && cz === gz) {
        tryPush(cur, goalFloor, cx, cz);
      }
    }
    if (onS12) {
      if (cf === 1 && cz === STAIR_Z_MIN) tryPush(cur, 2, cx, STAIR_Z_MIN - 1);
      if (cf === 2 && cz === STAIR_Z_MAX) tryPush(cur, 1, cx, STAIR_Z_MAX + 1);
      if (goalFloor !== cf && isStair12(gx, gz) && Math.abs(goalFloor - cf) === 1 && cz === gz) {
        tryPush(cur, goalFloor, cx, cz);
      }
    }
    if (onS23) {
      if (cf === 2 && cz === STAIR_Z_MIN) tryPush(cur, 3, cx, STAIR_Z_MIN - 1);
      if (cf === 3 && cz === STAIR_Z_MAX) tryPush(cur, 2, cx, STAIR_Z_MAX + 1);
      if (goalFloor !== cf && isStair23(gx, gz) && Math.abs(goalFloor - cf) === 1 && cz === gz) {
        tryPush(cur, goalFloor, cx, cz);
      }
    }
  }

  let endIdx = found ? goalIdx : closestIdx;
  const path: GridNode[] = [];
  while (endIdx !== -1 && endIdx !== startIdx) {
    const f = Math.floor(endIdx / plane) as FloorIndex;
    const rem = endIdx - f * plane;
    const px = rem % w;
    const pz = Math.floor(rem / w);
    path.push({ floor: f, x: px + 0.5, z: pz + 0.5 });
    endIdx = parent[endIdx];
  }
  path.reverse();
  return path;
}

export function hasLineOfSight(
  floors: TileType[][][],
  doors: Record<string, DoorState>,
  f1: FloorIndex,
  x1: number,
  z1: number,
  f2: FloorIndex,
  x2: number,
  z2: number,
  maxDist: number
): boolean {
  if (Math.abs(f1 - f2) > 1) return false;
  const nearStairOrAtrium = (f: FloorIndex, x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (isStairCoordOnFloor(f, x, z)) return true;
    const g = floors[f];
    if (ix >= STAIR01_X1 && ix <= STAIR01_X2 && (iz === STAIR_Z_MIN - 1 || iz === STAIR_Z_MAX + 1)) return true;
    if (ix >= STAIR12_X1 && ix <= STAIR12_X2 && (iz === STAIR_Z_MIN - 1 || iz === STAIR_Z_MAX + 1)) return true;
    if (ix >= STAIR23_X1 && ix <= STAIR23_X2 && (iz === STAIR_Z_MIN - 1 || iz === STAIR_Z_MAX + 1)) return true;
    if (g && g[iz]?.[ix] === 10) return true;
    return false;
  };
  if (f1 !== f2 && !(nearStairOrAtrium(f1, x1, z1) || nearStairOrAtrium(f2, x2, z2))) {
    return false;
  }

  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist) return false;
  if (dist < 0.05) return true;

  const step = 0.24;
  const steps = Math.ceil(dist / step);
  const sx = dx / steps;
  const sz = dz / steps;

  let cx = x1;
  let cz = z1;
  for (let i = 1; i < steps; i++) {
    cx += sx;
    cz += sz;
    const ix = Math.floor(cx);
    const iz = Math.floor(cz);
    if (f1 === f2) {
      if (isOpaqueTile(floors, doors, f1, ix, iz)) return false;
    } else {
      // Across floors (stair shafts), ray passes if EITHER floor is open at this sample
      const op1 = isOpaqueTile(floors, doors, f1, ix, iz);
      const op2 = isOpaqueTile(floors, doors, f2, ix, iz);
      if (op1 && op2) return false;
    }
  }
  return true;
}
