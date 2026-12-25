import {
  BearTrap,
  CandleState,
  DoorState,
  FloorIndex,
  GridNode,
  NoiseTrap,
  RoomDef,
  RoomId,
  TileType,
  WallCodeClue,
  WallSconce,
  WorldFixture,
} from './types';

export type DecorPropKind =
  | 'grandfather_clock'
  | 'tub'
  | 'chandelier'
  | 'fireplace'
  | 'stove'
  | 'water_tank'
  | 'shrine'
  | 'portrait'
  | 'rug'
  | 'runner_rug'
  | 'bookshelf_glb'
  | 'kitchen_counter'
  | 'sink_mirror'
  | 'toilet'
  | 'curtain_drapes'
  | 'book_set'
  | 'wooden_stool'
  | 'wheelchair'
  | 'sofa'
  | 'wooden_table'
  | 'sledgehammer_prop'
  | 'spare_torch'
  | 'old_door_leaning';

export interface DecorPropPlacement {
  kind: DecorPropKind;
  floor: FloorIndex;
  x: number;
  z: number;
  rotY: number;
  /** Half-extent in tiles along local X / Z when solid (undefined = non-solid flat rug/wall mount) */
  halfX?: number;
  halfZ?: number;
}

// 4-Floor Memorable Victorian Mansion ("Mourn House")
// Basement (0, y=-3.2m) · Ground Floor (1, y=0.0m) · Upper Floor w/ 3 Rooms Above Hall (2, y=+3.2m) · Top Floor / Attic (3, y=+6.4m)
export const MAP_WIDTH = 17;
export const MAP_HEIGHT = 14;
export const CELL_SIZE = 2.6;
export const FLOOR_HEIGHT = 3.2;

export const NUM_FLOORS = 4;
export const BASEMENT_FLOOR: FloorIndex = 0;
export const GROUND_FLOOR: FloorIndex = 1;
export const UPPER_FLOOR: FloorIndex = 2;
export const ATTIC_FLOOR: FloorIndex = 3;

export function floorToY(floor: FloorIndex): number {
  return (floor - 1) * FLOOR_HEIGHT;
}

export const EXIT_DOOR_X1 = 7;
export const EXIT_DOOR_X2 = 8;
export const EXIT_DOOR_Z = 13;
export const EXIT_CENTER_X = 8.0;

// Clear straight stair runs along the central spine (N = top, S = bottom)
export const STAIR01_X1 = 10;
export const STAIR01_X2 = 10;
export const STAIR12_X1 = 7;
export const STAIR12_X2 = 8;
export const STAIR23_X1 = 11;
export const STAIR23_X2 = 11;
export const STAIR_Z_MIN = 5;
export const STAIR_Z_MAX = 7;

export const ATRIUM_BOUNDS = { x1: 7, x2: 8, z1: 8, z2: 9 };
export const COURTYARD_BOUNDS = { x1: 14, x2: 15, z1: 9, z2: 12 };
export const BREACHED_ROOF_BOUNDS = { x1: 6, x2: 10, z1: 1, z2: 4 };

// Tile Legend:
// 0  = walkable floor
// 1  = peeling green damask wallpaper (Halls/Foyer/Gallery)
// 2  = dark walnut/mahogany wainscoting & paneling (Parlor/Dining)
// 3  = cracked aged plaster / tile (Kitchen/Bathroom)
// 4  = damp cellar stone (Basement/Pantry/Courtyard wall)
// 5  = attic aged timber (Top Floor / Attic)
// 6  = FRONT EXIT DOOR (Ground Floor south wall)
// 7  = interactive door (weathered paneled door, cellar door, or secret sliding bookcase)
// 8  = bedroom muted olive-floral wallpaper
// 9  = bookshelf wall (Study/Library)
// 10 = open cutout / sky void (Atrium balcony & Courtyard sky)
// 11 = walkable staircase ramp (0↔1 at x=10, 1↔2 at x=7..8, 2↔3 at x=11)
// 13 = low crouch-only crawl tunnel

// FLOOR 0: BASEMENT (y = -3.2m) — Cellar Vault + Boiler & Fuse Room + Basement Hall
const FLOOR_0_RAW: number[][] = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16
  [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], // 0
  [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 4, 4], // 1  Cellar Vault (1..8, 1..5)
  [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 4, 4], // 2
  [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 4, 4], // 3
  [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 4, 4], // 4
  [4, 0, 0, 0, 0, 0, 0, 0, 0, 4,11, 4, 4, 4, 4, 4, 4], // 5  STAIR01 (10, 5..7)
  [4, 4, 7, 4, 4, 4, 4, 7, 4, 4,11, 4, 4, 4, 4, 4, 4], // 6  Doors: (2,6) Vault-Boiler | (7,6) Vault-Hall
  [4, 0, 0, 0, 0, 4, 0, 0, 0, 4,11, 4, 4, 4, 4, 4, 4], // 7  Boiler & Fuse Room (1..4, 7..12) | North Alcove (6..8, 7)
  [4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4], // 8  Basement Hall (6..12, 8..12)
  [4, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4], // 9  Door (5,9) Boiler-Hall
  [4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4], // 10
  [4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4], // 11
  [4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4], // 12
  [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], // 13
];

// FLOOR 1: GROUND FLOOR (y = 0.0m) — Main Hall/Foyer, Kitchen (+ Back Courtyard), Parlor, Dining, Clock Lounge
const FLOOR_1_RAW: number[][] = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16
  [2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 3, 3, 3, 3, 3, 3], // 0
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 1  Dining (1..4) | Clock Lounge (6..10) | Kitchen (12..15)
  [2, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 3], // 2  Doors: (5,2) Dining-Lounge | (11,2) Kitchen-Lounge
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 3
  [2, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 3], // 4  North Walk -> Open Cellar Stairs (10,4->5..7) & Kitchen entry (11,4)
  [2, 2, 7, 2, 2, 1, 1,11,11, 1,11, 0, 4, 4, 7, 4, 3], // 5  Dining-Parlor (2,5) | STAIR12 (7..8) UP | STAIR01 (10) DOWN | Pantry N (14,5)
  [2, 0, 0, 0, 0, 1, 1,11,11, 1,11, 0, 7, 0, 0, 0, 4], // 6  Parlor Lounge (1..4, 6..12) | Pantry W (12,6) | Pantry (13..15, 6..7)
  [2, 0, 0, 0, 0, 1, 1,11,11, 1,11, 0, 4, 0, 0, 0, 4], // 7
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 7, 4, 4], // 8  Main Hall / Foyer (6..12, 8..12) | Pantry-Courtyard (14,8)
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 4], // 9  Back Courtyard (14..15, 9..12)
  [2, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 4], // 10 Parlor-Foyer (5,10) | Foyer-Courtyard (13,10)
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 4], // 11
  [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 4], // 12
  [2, 2, 2, 2, 2, 1, 1, 6, 6, 1, 1, 1, 1, 4, 4, 4, 4], // 13 Front Exit Door (7..8, 13)
];

// FLOOR 2: UPPER FLOOR (y = +3.2m) — Upper Hall + 3 Unmistakable Rooms: Master Bedroom, Bathroom, Study/Library
const FLOOR_2_RAW: number[][] = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16
  [3, 3, 3, 3, 3, 3, 3, 1, 1, 9, 9, 9, 9, 9, 9, 9, 9], // 0
  [3, 0, 0, 0, 0, 0, 3, 0, 0, 9, 0, 0, 0, 0, 0, 0, 9], // 1  Bathroom (1..5, 1..3) | Upper North Hall (7..8) | Study/Library (10..15, 1..3)
  [3, 0, 0, 0, 0, 0, 7, 0, 0, 7, 0, 0, 0, 0, 0, 0, 9], // 2  Bath Door (6,2) | Study Door (9,2)
  [3, 0, 0, 0, 0, 0, 3, 0, 0, 9, 0, 0, 0, 0, 0, 0, 9], // 3
  [3, 3, 3, 3, 3, 3, 0, 0, 0, 0, 1, 1, 1, 9, 7, 9, 9], // 4  Upper N Gallery (6..9,4) | Secret Sliding Bookcase (14,4)
  [8, 8, 8, 8, 8, 8, 0,11,11, 0, 1,11, 9, 0, 0, 0, 9], // 5  West Gallery (6) | STAIR12 (7..8) | East Gallery (9) | STAIR23 (11) UP | Secret Vault (13..15, 5..6)
  [8, 0, 0, 0, 0, 8, 0,11,11, 0, 1,11, 9, 0, 0, 0, 9], // 6  Master Bedroom (1..4, 6..12)
  [8, 0, 0, 0, 0, 8, 0,11,11, 0, 1,11, 9, 9, 9, 9, 9], // 7
  [8, 0, 0, 0, 0, 8, 0,10,10, 0, 0, 0, 0, 1, 1, 1, 1], // 8  Upper South Hall (6..12, 8..12) | Atrium Balcony (7..8, 8..9)
  [8, 0, 0, 0, 0, 7, 0,10,10, 0, 0, 0, 0, 1,10,10, 1], // 9  Master Bedroom Door (5,9 OPEN!) | Courtyard Sky Void (14..15, 9..12)
  [8, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 1,10,10, 1], // 10
  [8, 0, 0, 0, 0,13, 0, 0, 0, 0, 0, 0, 0, 1,10,10, 1], // 11 Low crawlway (5,11)
  [8, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 1,10,10, 1], // 12
  [8, 8, 8, 8, 8, 8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 13
];

// FLOOR 3: TOP FLOOR / ATTIC (y = +6.4m) — Breached Roof Loft + Attic Storage + Eaves + Hidden Shrine + Water Tank
const FLOOR_3_RAW: number[][] = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16
  [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], // 0
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5], // 1  Attic Storage (1..4, 1..5) | Breached Roof (6..10, 1..4) | Shrine (12..15, 1..3)
  [5, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 5], // 2  Storage Door (5,2) | Shrine Door (11,2)
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5], // 3
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5], // 4  Attic Top Walk -> STAIR23 Top (11,4)
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5,11, 5, 5, 5, 5, 5], // 5  STAIR23 (11, 5..7)
  [5, 5, 7, 5, 5, 5, 0, 0, 0, 0, 5,11, 5, 5, 5, 5, 5], // 6  Storage-Eaves (2,6)
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5,11, 5, 5, 5, 5, 5], // 7  Eaves Loft (1..4, 7..12) | Attic Beams (6..9, 5..8)
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 5], // 8
  [5, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 5,10,10, 5], // 9  Eaves-Loft (5,9) | Water Tank Wing (10..12, 9..12) | Courtyard Sky (14..15)
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5,10,10, 5], // 10
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5,10,10, 5], // 11
  [5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5,10,10, 5], // 12
  [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], // 13
];

export const MANSION_ROOMS: RoomDef[] = [
  // Floor 0: Basement
  { id: 'cellar', floor: 0, name: 'Cellar Vault', x1: 1, z1: 1, x2: 8, z2: 5, floorTheme: 'stone' },
  { id: 'boiler', floor: 0, name: 'Boiler & Fuse Room', x1: 1, z1: 7, x2: 4, z2: 12, floorTheme: 'stone' },
  { id: 'hall_down', floor: 0, name: 'Basement Hall', x1: 0, z1: 7, x2: 12, z2: 12, floorTheme: 'stone' },
  // Floor 1: Ground Floor
  { id: 'dining', floor: 1, name: 'Dining Room', x1: 1, z1: 1, x2: 4, z2: 4, floorTheme: 'carpet' },
  { id: 'clock_hall', floor: 1, name: 'Clock Lounge', x1: 6, z1: 1, x2: 10, z2: 3, floorTheme: 'wood' },
  { id: 'kitchen', floor: 1, name: 'Kitchen', x1: 12, z1: 1, x2: 15, z2: 4, floorTheme: 'tile' },
  { id: 'pantry', floor: 1, name: 'Pantry', x1: 13, z1: 6, x2: 15, z2: 7, floorTheme: 'stone' },
  { id: 'parlor', floor: 1, name: 'Parlor Lounge', x1: 1, z1: 6, x2: 4, z2: 12, floorTheme: 'carpet' },
  { id: 'foyer', floor: 1, name: 'Main Hall', x1: 6, z1: 8, x2: 12, z2: 12, floorTheme: 'carpet' },
  { id: 'courtyard', floor: 1, name: 'Back Courtyard', x1: 14, z1: 9, x2: 15, z2: 12, floorTheme: 'dirt' },
  { id: 'hall_down', floor: 1, name: 'Ground Hall', x1: 0, z1: 4, x2: 15, z2: 12, floorTheme: 'wood' },
  // Floor 2: Upper Floor (3 rooms above Upper Hall)
  { id: 'bathroom', floor: 2, name: 'Bathroom', x1: 1, z1: 1, x2: 5, z2: 3, floorTheme: 'tile' },
  { id: 'study', floor: 2, name: 'Study & Library', x1: 10, z1: 1, x2: 15, z2: 3, floorTheme: 'carpet' },
  { id: 'archive', floor: 2, name: 'Secret Study Vault', x1: 13, z1: 5, x2: 15, z2: 6, floorTheme: 'wood' },
  { id: 'master', floor: 2, name: 'Master Bedroom', x1: 1, z1: 6, x2: 4, z2: 12, floorTheme: 'wood' },
  { id: 'gallery', floor: 2, name: 'Upper Hall', x1: 0, z1: 1, x2: 15, z2: 12, floorTheme: 'wood' },
  // Floor 3: Top Floor / Attic
  { id: 'attic_storage', floor: 3, name: 'Attic Storage', x1: 1, z1: 1, x2: 4, z2: 5, floorTheme: 'wood' },
  { id: 'eaves', floor: 3, name: 'Eaves Loft', x1: 1, z1: 7, x2: 4, z2: 12, floorTheme: 'wood' },
  { id: 'shrine', floor: 3, name: 'Hidden Shrine', x1: 12, z1: 1, x2: 15, z2: 3, floorTheme: 'stone' },
  { id: 'water_tank', floor: 3, name: 'Water Tank Loft', x1: 10, z1: 9, x2: 12, z2: 12, floorTheme: 'stone' },
  { id: 'attic_beams', floor: 3, name: 'Attic Loft', x1: 5, z1: 1, x2: 12, z2: 12, floorTheme: 'wood' },
];

export function isStair01(x: number, z: number): boolean {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  return ix >= STAIR01_X1 && ix <= STAIR01_X2 && iz >= STAIR_Z_MIN && iz <= STAIR_Z_MAX;
}

export function isStair12(x: number, z: number): boolean {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  return ix >= STAIR12_X1 && ix <= STAIR12_X2 && iz >= STAIR_Z_MIN && iz <= STAIR_Z_MAX;
}

export function isStair23(x: number, z: number): boolean {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  return ix >= STAIR23_X1 && ix <= STAIR23_X2 && iz >= STAIR_Z_MIN && iz <= STAIR_Z_MAX;
}

export function isStairCoordOnFloor(floor: FloorIndex, x: number, z: number): boolean {
  if (floor === 0) return isStair01(x, z);
  if (floor === 1) return isStair01(x, z) || isStair12(x, z);
  if (floor === 2) return isStair12(x, z) || isStair23(x, z);
  return isStair23(x, z);
}

export function isStairCoord(x: number, z: number): boolean {
  return isStair01(x, z) || isStair12(x, z) || isStair23(x, z);
}

export function getStairElevation(z: number, lowerFloor: 0 | 1 | 2 = 0): number {
  const zBot = STAIR_Z_MAX + 0.95;
  const zTop = STAIR_Z_MIN + 0.05;
  const t = Math.max(0, Math.min(1, (zBot - z) / (zBot - zTop)));
  return floorToY(lowerFloor) + t * FLOOR_HEIGHT;
}

export function getFloorHeightAt(x: number, z: number, currentFloor: FloorIndex): number {
  if (isStair01(x, z) && (currentFloor === 0 || currentFloor === 1)) {
    return getStairElevation(z, 0);
  }
  if (isStair12(x, z) && (currentFloor === 1 || currentFloor === 2)) {
    return getStairElevation(z, 1);
  }
  if (isStair23(x, z) && (currentFloor === 2 || currentFloor === 3)) {
    return getStairElevation(z, 2);
  }
  return floorToY(currentFloor);
}

// Spawn player upstairs in Master Bedroom facing East straight toward the open door into Upper Hall!
export const PLAYER_SPAWN: GridNode & { angle: number } = {
  floor: 2,
  x: 2.4,
  z: 9.5,
  angle: 0,
};

// Spawn Granny downstairs in Kitchen so player has ample room on Upper Floor to orient first
export const ENTITY_SPAWN: GridNode = {
  floor: 1,
  x: 14.0,
  z: 3.2,
};

// 4-Floor Granny patrol route: Kitchen, Dining, Parlor, Main Hall, Basement Vault/Boiler, Upper Hall/Bath/Study, and Attic Loft
export const ENTITY_PATROL_WAYPOINTS: GridNode[] = [
  // Ground Floor (1)
  { floor: 1, x: 14.0, z: 3.2 },
  { floor: 1, x: 8.5, z: 2.5 },
  { floor: 1, x: 2.8, z: 2.5 },
  { floor: 1, x: 2.8, z: 8.2 },
  { floor: 1, x: 8.0, z: 10.6 },
  { floor: 1, x: 14.6, z: 10.2 },
  { floor: 1, x: 11.4, z: 8.5 },
  // Descend STAIR01 (1 -> 0) into Basement
  { floor: 1, x: 10.5, z: 4.5 },
  { floor: 0, x: 10.5, z: 8.5 },
  { floor: 0, x: 2.5, z: 9.5 },
  { floor: 0, x: 4.5, z: 3.2 },
  { floor: 0, x: 7.5, z: 8.5 },
  // Ascend STAIR01 (0 -> 1) -> STAIR12 (1 -> 2) into Upper Floor
  { floor: 1, x: 10.5, z: 4.5 },
  { floor: 1, x: 8.0, z: 8.5 },
  { floor: 2, x: 8.0, z: 4.2 },
  { floor: 2, x: 3.2, z: 2.5 },
  { floor: 2, x: 12.2, z: 2.5 },
  { floor: 2, x: 6.5, z: 8.8 },
  { floor: 2, x: 10.2, z: 10.8 },
  // Ascend STAIR23 (2 -> 3) into Top Floor / Attic
  { floor: 3, x: 11.5, z: 4.4 },
  { floor: 3, x: 14.0, z: 2.5 },
  { floor: 3, x: 8.0, z: 2.5 },
  { floor: 3, x: 2.8, z: 3.2 },
  { floor: 3, x: 2.8, z: 9.5 },
  { floor: 3, x: 8.0, z: 10.5 },
  // Descend Attic -> Upper -> Ground
  { floor: 2, x: 11.5, z: 8.5 },
  { floor: 1, x: 8.0, z: 8.5 },
];

export const CREAK_FLOOR_COORDS: Array<[FloorIndex, number, number]> = [
  // Upper Floor creaks outside Bedroom / Gallery
  [2, 6, 9],
  [2, 9, 8],
  [2, 7, 10],
  [2, 9, 5],
  // Ground Floor creaks
  [1, 6, 9],
  [1, 11, 6],
  [1, 8, 11],
  [1, 4, 8],
  // Attic loose boards
  [3, 8, 3],
  [3, 7, 7],
  [3, 8, 11],
];

export const WALL_SCONCES: WallSconce[] = [
  // Basement (0)
  { floor: 0, x: 10.5, z: 12.88, intensity: 1.05, phase: 0.4, color: 'amber' },
  { floor: 0, x: 6.12, z: 9.5, intensity: 1.0, phase: 1.9, color: 'cold' },
  { floor: 0, x: 1.12, z: 9.5, intensity: 0.95, phase: 2.8, color: 'amber' },
  { floor: 0, x: 4.5, z: 1.12, intensity: 1.0, phase: 3.6, color: 'amber' },
  // Ground Floor (1)
  { floor: 1, x: 6.12, z: 11.2, intensity: 1.3, phase: 0.6, color: 'amber' },
  { floor: 1, x: 12.88, z: 11.2, intensity: 1.28, phase: 1.7, color: 'amber' },
  { floor: 1, x: 8.0, z: 4.12, intensity: 1.15, phase: 2.4, color: 'amber' },
  { floor: 1, x: 1.12, z: 9.5, intensity: 1.15, phase: 1.1, color: 'amber' },
  { floor: 1, x: 2.8, z: 1.12, intensity: 1.12, phase: 3.1, color: 'amber' },
  { floor: 1, x: 14.0, z: 1.12, intensity: 1.12, phase: 4.2, color: 'cold' },
  // Upper Floor (2)
  { floor: 2, x: 1.12, z: 9.2, intensity: 1.25, phase: 0.5, color: 'amber' },
  { floor: 2, x: 6.12, z: 7.2, intensity: 1.18, phase: 1.5, color: 'amber' },
  { floor: 2, x: 9.88, z: 6.8, intensity: 1.18, phase: 2.3, color: 'amber' },
  { floor: 2, x: 8.0, z: 1.12, intensity: 1.15, phase: 3.5, color: 'cold' },
  { floor: 2, x: 3.5, z: 1.12, intensity: 1.05, phase: 1.6, color: 'cold' },
  { floor: 2, x: 12.5, z: 1.12, intensity: 1.1, phase: 4.1, color: 'amber' },
  // Top Floor / Attic (3)
  { floor: 3, x: 8.0, z: 1.12, intensity: 1.35, phase: 0.8, color: 'cold' },
  { floor: 3, x: 1.12, z: 3.0, intensity: 1.0, phase: 2.0, color: 'amber' },
  { floor: 3, x: 14.0, z: 1.12, intensity: 1.25, phase: 3.2, color: 'amber' },
  { floor: 3, x: 8.5, z: 12.88, intensity: 1.05, phase: 4.0, color: 'cold' },
];

export function createMapFloors(): TileType[][][] {
  return [
    FLOOR_0_RAW.map((row) => row.map((v) => v as TileType)),
    FLOOR_1_RAW.map((row) => row.map((v) => v as TileType)),
    FLOOR_2_RAW.map((row) => row.map((v) => v as TileType)),
    FLOOR_3_RAW.map((row) => row.map((v) => v as TileType)),
  ];
}

export function createInitialDoors(floors: TileType[][][]): Record<string, DoorState> {
  const doors: Record<string, DoorState> = {};
  for (let f = 0; f < NUM_FLOORS; f++) {
    const grid = floors[f];
    for (let z = 0; z < grid.length; z++) {
      for (let x = 0; x < grid[z].length; x++) {
        if (grid[z][x] === 7) {
          const left = grid[z][x - 1] ?? 1;
          const right = grid[z][x + 1] ?? 1;
          const horizWall = left > 0 && right > 0 && left !== 7 && right !== 7 && left !== 10 && right !== 10;
          const key = `${f}:${x},${z}`;
          // Master Bedroom door (2:5,9) starts OPEN into Upper Hall
          const startsOpen = f === UPPER_FLOOR && x === 5 && z === 9;
          const isSecretBookcase = f === UPPER_FLOOR && x === 14 && z === 4;
          const isCellarDoor = f === BASEMENT_FLOOR && (x === 7 && z === 6);
          doors[key] = {
            key,
            floor: f as FloorIndex,
            x,
            z,
            open: startsOpen,
            orientation: horizWall ? 'h' : 'v',
            openAmount: startsOpen ? 1 : 0,
            isSecretBookcase,
            isCellarDoor,
          };
        }
      }
    }
  }
  return doors;
}

export function createInitialNoiseTraps(): NoiseTrap[] {
  return [
    {
      uid: 'cans_pantry',
      floor: 1,
      x: 14.2,
      z: 6.5,
      triggered: false,
      label: 'Falling Cans Trap',
      radius: 14.5,
    },
  ];
}

export function createInitialBearTraps(): BearTrap[] {
  return [
    {
      uid: 'trap_gallery',
      floor: 2,
      x: 6.5,
      z: 10.8,
      armed: true,
      label: 'Rusty Bear Trap',
      cooldown: 0,
    },
    {
      uid: 'trap_foyer',
      floor: 1,
      x: 11.4,
      z: 9.8,
      armed: true,
      label: 'Rusty Bear Trap',
      cooldown: 0,
    },
    {
      uid: 'trap_basement',
      floor: 0,
      x: 8.5,
      z: 10.5,
      armed: true,
      label: 'Rusty Bear Trap',
      cooldown: 0,
    },
  ];
}

export function createInitialFixtures(): WorldFixture[] {
  return [
    // Ground Floor Exit Door (south wall of Main Hall at x=7..8, z=13)
    { uid: 'exit_door', type: 'exit_door', label: 'Front Exit Door', floor: 1, x: EXIT_CENTER_X, z: 12.55, rotationY: 0, opened: false, roomId: 'foyer' },
    // Basement (0) interactables & hiding spots
    { uid: 'fuse_parlor', type: 'fuse_box', label: 'Alarm Fuse Box', floor: 0, x: 1.35, z: 9.5, rotationY: Math.PI / 2, opened: false, roomId: 'boiler' },
    { uid: 'chest_cellar', type: 'chest', label: 'Jammed Chest', floor: 0, x: 4.5, z: 1.35, rotationY: 0, opened: false, roomId: 'cellar' },
    { uid: 'chest_gun', type: 'chest', label: 'Metal Gun Box', floor: 0, x: 4.35, z: 11.4, rotationY: -Math.PI / 2, opened: false, roomId: 'boiler' },
    { uid: 'wardrobe_basement', type: 'wardrobe', label: 'Cellar Locker', floor: 0, x: 12.48, z: 12.2, rotationY: -Math.PI / 2, opened: false, roomId: 'hall_down' },
    // Ground Floor (1) interactables & hiding spots
    { uid: 'wardrobe_parlor', type: 'wardrobe', label: 'Parlor Wardrobe', floor: 1, x: 1.65, z: 12.48, rotationY: Math.PI, opened: false, roomId: 'parlor' },
    { uid: 'bed_parlor_sofa', type: 'bed', label: 'Parlor Sofa', floor: 1, x: 3.65, z: 12.25, rotationY: 0, opened: false, roomId: 'parlor' },
    { uid: 'wardrobe_den', type: 'wardrobe', label: 'Hall Coat Closet', floor: 1, x: 6.45, z: 12.48, rotationY: Math.PI, opened: false, roomId: 'foyer' },
    { uid: 'table_dining', type: 'table', label: 'Dining Table', floor: 1, x: 2.8, z: 2.8, rotationY: 0, opened: false, roomId: 'dining' },
    { uid: 'bed_dining_settee', type: 'bed', label: 'Dining Settee', floor: 1, x: 1.45, z: 2.8, rotationY: Math.PI / 2, opened: false, roomId: 'dining' },
    { uid: 'wardrobe_kitchen', type: 'wardrobe', label: 'Utility Closet', floor: 1, x: 15.66, z: 4.2, rotationY: -Math.PI / 2, opened: false, roomId: 'kitchen' },
    // Upper Floor (2) interactables & hiding spots across the 3 recognizable rooms
    { uid: 'wardrobe_bedroom', type: 'wardrobe', label: 'Wooden Wardrobe', floor: 2, x: 1.65, z: 12.48, rotationY: Math.PI, opened: false, roomId: 'master' },
    { uid: 'bed_master', type: 'bed', label: 'Heavy Bed', floor: 2, x: 4.38, z: 12.5, rotationY: 0, opened: false, roomId: 'master' },
    { uid: 'wardrobe_bathroom', type: 'wardrobe', label: 'Medicine Cabinet', floor: 2, x: 2.4, z: 3.68, rotationY: Math.PI, opened: false, roomId: 'bathroom' },
    { uid: 'table_study', type: 'table', label: 'Study Desk', floor: 2, x: 12.2, z: 2.45, rotationY: 0, opened: false, roomId: 'study' },
    { uid: 'safe_study', type: 'safe', label: 'Iron Safe', floor: 2, x: 11.0, z: 3.7, rotationY: Math.PI, opened: false, roomId: 'study' },
    // Top Floor / Attic (3) interactables & hiding spots
    { uid: 'wardrobe_attic', type: 'wardrobe', label: 'Attic Hiding Chest', floor: 3, x: 1.35, z: 1.85, rotationY: Math.PI / 2, opened: false, roomId: 'attic_storage' },
    { uid: 'bed_attic', type: 'bed', label: 'Attic Bed', floor: 3, x: 4.35, z: 4.2, rotationY: 0, opened: false, roomId: 'attic_storage' },
    { uid: 'table_attic', type: 'table', label: 'Work Bench', floor: 3, x: 8.0, z: 10.8, rotationY: 0, opened: false, roomId: 'attic_beams' },
    { uid: 'crate_attic', type: 'crate', label: 'Nailed Crate', floor: 3, x: 15.5, z: 2.5, rotationY: -Math.PI / 2, opened: false, roomId: 'shrine' },
    { uid: 'wardrobe_eaves', type: 'wardrobe', label: 'Eaves Trunk', floor: 3, x: 1.35, z: 11.4, rotationY: Math.PI / 2, opened: false, roomId: 'eaves' },
    { uid: 'bed_eaves', type: 'bed', label: 'Eaves Bed', floor: 3, x: 4.35, z: 11.2, rotationY: 0, opened: false, roomId: 'eaves' },
    // Interactive 3-section tool drawers across all 4 floors (sections 1/2/3 openable anytime; many sections empty!)
    { uid: 'drawer_master', type: 'drawer_cabinet', label: 'Bedroom Drawers', floor: 2, x: 2.85, z: 6.32, rotationY: 0, opened: false, sectionsOpened: [false, false, false], roomId: 'master' },
    { uid: 'drawer_bathroom', type: 'drawer_cabinet', label: 'Bathroom Drawers', floor: 2, x: 4.4, z: 3.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'bathroom' },
    { uid: 'drawer_study', type: 'drawer_cabinet', label: 'Study Drawers', floor: 2, x: 14.2, z: 1.32, rotationY: 0, opened: false, sectionsOpened: [false, false, false], roomId: 'study' },
    { uid: 'drawer_archive', type: 'drawer_cabinet', label: 'Secret Vault Drawers', floor: 2, x: 15.65, z: 5.85, rotationY: -Math.PI / 2, opened: false, sectionsOpened: [false, false, false], roomId: 'archive' },
    { uid: 'drawer_upper_hall', type: 'drawer_cabinet', label: 'Upper Hall Drawers', floor: 2, x: 11.0, z: 12.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'gallery' },
    { uid: 'drawer_parlor', type: 'drawer_cabinet', label: 'Parlor Drawers', floor: 1, x: 3.65, z: 6.32, rotationY: 0, opened: false, sectionsOpened: [false, false, false], roomId: 'parlor' },
    { uid: 'drawer_dining', type: 'drawer_cabinet', label: 'Dining Sideboard Drawers', floor: 1, x: 3.4, z: 1.32, rotationY: 0, opened: false, sectionsOpened: [false, false, false], roomId: 'dining' },
    { uid: 'drawer_clock', type: 'drawer_cabinet', label: 'Lounge Drawers', floor: 1, x: 10.65, z: 3.55, rotationY: -Math.PI / 2, opened: false, sectionsOpened: [false, false, false], roomId: 'clock_hall' },
    { uid: 'drawer_foyer', type: 'drawer_cabinet', label: 'Foyer Drawers', floor: 1, x: 11.0, z: 12.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'foyer' },
    { uid: 'drawer_boiler', type: 'drawer_cabinet', label: 'Boiler Tool Drawers', floor: 0, x: 3.2, z: 12.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'boiler' },
    { uid: 'drawer_cellar', type: 'drawer_cabinet', label: 'Cellar Vault Drawers', floor: 0, x: 8.68, z: 3.4, rotationY: -Math.PI / 2, opened: false, sectionsOpened: [false, false, false], roomId: 'cellar' },
    { uid: 'drawer_basement_hall', type: 'drawer_cabinet', label: 'Cellar Hall Drawers', floor: 0, x: 10.5, z: 12.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'hall_down' },
    { uid: 'drawer_eaves', type: 'drawer_cabinet', label: 'Attic Trunk Drawers', floor: 3, x: 3.2, z: 12.66, rotationY: Math.PI, opened: false, sectionsOpened: [false, false, false], roomId: 'eaves' },
    { uid: 'drawer_attic_storage', type: 'drawer_cabinet', label: 'Storage Drawers', floor: 3, x: 1.34, z: 3.65, rotationY: Math.PI / 2, opened: false, sectionsOpened: [false, false, false], roomId: 'attic_storage' },
    // Backyard Courtyard shovel dig spot (unearths Padlock Key)
    { uid: 'dig_courtyard', type: 'dig_spot', label: 'Marked Dirt Mound', floor: 1, x: 15.0, z: 10.6, rotationY: 0, opened: false, roomId: 'courtyard' },
  ];
}

export interface SpawnAnchor {
  floor: FloorIndex;
  x: number;
  z: number;
  roomId: RoomId;
  group: 'early' | 'mid' | 'deep';
}

export const ITEM_SPAWN_ANCHORS: SpawnAnchor[] = [
  // Early friendly spawns (Master Bedroom & Upper Hall)
  { floor: 2, x: 3.4, z: 8.8, roomId: 'master', group: 'early' },
  { floor: 2, x: 6.5, z: 7.5, roomId: 'gallery', group: 'early' },
  { floor: 2, x: 9.8, z: 11.4, roomId: 'gallery', group: 'early' },
  // Mid mansion spawns (Bathroom, Study, Parlor, Dining, Courtyard)
  { floor: 2, x: 3.5, z: 2.5, roomId: 'bathroom', group: 'mid' },
  { floor: 2, x: 13.6, z: 2.5, roomId: 'study', group: 'mid' },
  { floor: 2, x: 14.4, z: 6.0, roomId: 'archive', group: 'mid' },
  { floor: 1, x: 2.6, z: 10.6, roomId: 'parlor', group: 'mid' },
  { floor: 1, x: 4.1, z: 2.8, roomId: 'dining', group: 'mid' },
  { floor: 1, x: 14.4, z: 12.0, roomId: 'courtyard', group: 'mid' },
  // Deep wing spawns (Basement, Kitchen, Pantry, Attic)
  { floor: 0, x: 4.5, z: 3.6, roomId: 'cellar', group: 'deep' },
  { floor: 0, x: 2.6, z: 9.5, roomId: 'boiler', group: 'deep' },
  { floor: 1, x: 14.2, z: 3.2, roomId: 'kitchen', group: 'deep' },
  { floor: 1, x: 14.8, z: 6.8, roomId: 'pantry', group: 'deep' },
  { floor: 3, x: 11.6, z: 10.5, roomId: 'water_tank', group: 'deep' },
  { floor: 3, x: 8.0, z: 2.6, roomId: 'attic_beams', group: 'deep' },
  { floor: 3, x: 13.4, z: 2.4, roomId: 'shrine', group: 'deep' },
];

export function getRoomAt(floor: FloorIndex, x: number, z: number, rooms: RoomDef[] = MANSION_ROOMS): RoomId {
  const fallback: RoomId =
    floor === 3 ? 'attic_beams' : floor === 2 ? 'gallery' : 'hall_down';
  for (const r of rooms) {
    if (r.floor !== floor) continue;
    if (r.id === 'gallery' || r.id === 'hall_down' || r.id === 'attic_beams') continue;
    if (x >= r.x1 && x <= r.x2 + 1 && z >= r.z1 && z <= r.z2 + 1) {
      return r.id;
    }
  }
  return fallback;
}

export function getRoomName(roomId: RoomId, rooms: RoomDef[] = MANSION_ROOMS): string {
  return rooms.find((r) => r.id === roomId)?.name ?? 'Mansion Hall';
}

// Shared half-extents (in grid tiles, CELL_SIZE = 2.6m) for all solid decorative props so 3D visuals & collision match 1:1
// IMPORTANT: Keep prop sizes and real-world proportions untouched!
export const DECOR_SOLID_HALF_EXTENTS: Partial<Record<DecorPropKind, [number, number]>> = {
  grandfather_clock: [0.14, 0.12],
  fireplace: [0.38, 0.18],
  stove: [0.26, 0.18],
  tub: [0.39, 0.21],
  sink_mirror: [0.17, 0.13],
  water_tank: [0.32, 0.32],
  shrine: [0.24, 0.15],
  bookshelf_glb: [0.28, 0.13],
  kitchen_counter: [0.42, 0.16],
  toilet: [0.12, 0.16],
  wooden_stool: [0.09, 0.09],
  wheelchair: [0.16, 0.18],
  sofa: [0.36, 0.14],
  wooden_table: [0.28, 0.15],
};

function makeDecor(
  kind: DecorPropKind,
  floor: FloorIndex,
  x: number,
  z: number,
  rotY = 0
): DecorPropPlacement {
  const ext = DECOR_SOLID_HALF_EXTENTS[kind];
  return ext
    ? { kind, floor, x, z, rotY, halfX: ext[0], halfZ: ext[1] }
    : { kind, floor, x, z, rotY };
}

// Wall-flush & room-proportioned furnishings using the uploaded 4K models + architectural landmarks across ALL 4 floors
export const MANSION_DECOR_PROPS: DecorPropPlacement[] = [
  // === FLOOR 0: BASEMENT (Cellar Vault, Boiler & Fuse Room, Basement Hall) ===
  makeDecor('wooden_table', 0, 2.8, 1.8, 0),
  makeDecor('wooden_stool', 0, 2.8, 2.55, 0.12),
  makeDecor('sledgehammer_prop', 0, 3.55, 1.32, 0.25),
  makeDecor('old_door_leaning', 0, 5.4, 5.84, Math.PI),
  makeDecor('sofa', 0, 3.85, 5.52, Math.PI),
  makeDecor('bookshelf_glb', 0, 6.2, 1.25, 0),
  makeDecor('wooden_stool', 0, 2.35, 8.3, 0.4),
  makeDecor('wooden_table', 0, 1.48, 11.65, Math.PI / 2),
  makeDecor('spare_torch', 0, 1.48, 11.6, 0.65),
  makeDecor('sledgehammer_prop', 0, 4.66, 7.75, -Math.PI / 2),
  makeDecor('wooden_stool', 0, 6.2, 12.25, -0.25),
  makeDecor('sofa', 0, 8.4, 12.52, Math.PI),
  makeDecor('wheelchair', 0, 12.35, 10.45, -Math.PI * 0.58),

  // === FLOOR 1: GROUND FLOOR (Main Hall, Parlor, Dining, Clock Lounge, Kitchen, Pantry) ===
  // Main Hall / Foyer
  makeDecor('grandfather_clock', 1, 6.28, 9.1, Math.PI / 2),
  makeDecor('runner_rug', 1, 8.0, 10.6, 0),
  makeDecor('chandelier', 1, 8.0, 9.2, 0),
  makeDecor('sofa', 1, 9.65, 12.52, Math.PI),
  makeDecor('sofa', 1, 12.5, 8.85, -Math.PI / 2),
  makeDecor('wooden_stool', 1, 6.42, 10.95, 0.2),
  makeDecor('portrait', 1, 6.06, 10.0, Math.PI / 2),
  makeDecor('portrait', 1, 12.94, 8.9, -Math.PI / 2),
  // Parlor Lounge
  makeDecor('rug', 1, 2.8, 9.4, Math.PI / 2),
  makeDecor('chandelier', 1, 2.8, 9.2, 0),
  makeDecor('fireplace', 1, 1.32, 9.2, Math.PI / 2),
  makeDecor('wooden_table', 1, 2.8, 9.2, 0),
  makeDecor('book_set', 1, 2.72, 9.14, 0.2),
  makeDecor('sofa', 1, 4.46, 7.9, -Math.PI / 2),
  makeDecor('curtain_drapes', 1, 1.06, 8.2, Math.PI / 2),
  makeDecor('portrait', 1, 4.92, 7.8, -Math.PI / 2),
  // Dining Room
  makeDecor('rug', 1, 2.8, 2.8, 0),
  makeDecor('chandelier', 1, 2.8, 2.8, 0),
  makeDecor('wooden_stool', 1, 2.25, 2.28, 0.2),
  makeDecor('wooden_stool', 1, 3.35, 2.28, -0.2),
  makeDecor('wooden_stool', 1, 2.25, 3.32, 0.3),
  makeDecor('wooden_stool', 1, 3.35, 3.32, -0.1),
  makeDecor('curtain_drapes', 1, 2.2, 1.06, 0),
  // Clock Lounge
  makeDecor('grandfather_clock', 1, 6.28, 3.28, Math.PI / 2),
  makeDecor('bookshelf_glb', 1, 8.2, 1.25, 0),
  makeDecor('sofa', 1, 9.5, 1.32, 0),
  makeDecor('wooden_table', 1, 9.5, 2.2, 0),
  makeDecor('book_set', 1, 9.48, 2.2, -0.22),
  makeDecor('portrait', 1, 6.06, 1.5, Math.PI / 2),
  // Kitchen
  makeDecor('stove', 1, 13.8, 1.35, 0),
  makeDecor('kitchen_counter', 1, 15.68, 2.6, -Math.PI / 2),
  makeDecor('wooden_stool', 1, 14.55, 4.25, -0.35),
  makeDecor('wooden_stool', 1, 12.45, 3.25, 0.3),

  // === FLOOR 2: UPPER FLOOR (Upper Hall, Master Bedroom, Bathroom, Study & Library) ===
  // Master Bedroom (player spawns here — clean corner bed & crouchway completely clear)
  makeDecor('rug', 2, 3.0, 9.5, 0),
  makeDecor('chandelier', 2, 2.8, 9.4, 0),
  makeDecor('wooden_table', 2, 1.36, 7.6, Math.PI / 2),
  makeDecor('book_set', 2, 1.36, 7.55, 0.25),
  makeDecor('sofa', 2, 4.46, 7.65, -Math.PI / 2),
  makeDecor('wooden_stool', 2, 1.35, 10.1, 0.4),
  makeDecor('curtain_drapes', 2, 1.06, 10.6, Math.PI / 2),
  makeDecor('curtain_drapes', 2, 3.2, 12.92, Math.PI),
  makeDecor('portrait', 2, 4.92, 7.6, -Math.PI / 2),
  makeDecor('portrait', 2, 4.92, 10.6, -Math.PI / 2),
  // Bathroom
  makeDecor('tub', 2, 2.4, 1.38, 0),
  makeDecor('toilet', 2, 1.36, 3.45, Math.PI / 2),
  makeDecor('sink_mirror', 2, 4.4, 1.25, 0),
  makeDecor('curtain_drapes', 2, 3.4, 1.06, 0),
  // Study & Library
  makeDecor('rug', 2, 12.2, 2.4, 0),
  makeDecor('book_set', 2, 12.16, 2.52, 0.14),
  makeDecor('wooden_stool', 2, 12.2, 3.02, 0),
  makeDecor('bookshelf_glb', 2, 12.0, 1.22, 0),
  makeDecor('bookshelf_glb', 2, 15.72, 2.3, -Math.PI / 2),
  makeDecor('sofa', 2, 15.42, 3.42, Math.PI),
  makeDecor('portrait', 2, 10.06, 1.5, Math.PI / 2),
  // Secret Archive Vault
  makeDecor('bookshelf_glb', 2, 13.38, 5.26, 0),
  // Upper Hall accents
  makeDecor('runner_rug', 2, 8.0, 2.8, Math.PI / 2),
  makeDecor('sofa', 2, 7.35, 12.52, Math.PI),
  makeDecor('sofa', 2, 9.2, 12.52, Math.PI),
  makeDecor('wooden_table', 2, 12.48, 11.4, -Math.PI / 2),
  makeDecor('wheelchair', 2, 12.4, 9.8, -Math.PI * 0.55),
  makeDecor('portrait', 2, 6.06, 11.4, Math.PI / 2),

  // === FLOOR 3: TOP FLOOR / ATTIC (Attic Storage, Eaves Loft, Shrine, Water Tank) ===
  makeDecor('wooden_table', 3, 3.0, 1.35, 0),
  makeDecor('sofa', 3, 1.48, 5.2, Math.PI / 2),
  makeDecor('sledgehammer_prop', 3, 4.66, 2.95, -Math.PI / 2),
  makeDecor('wooden_stool', 3, 1.45, 8.2, 0.3),
  makeDecor('old_door_leaning', 3, 4.74, 7.65, -Math.PI / 2),
  makeDecor('shrine', 3, 14.2, 1.35, 0),
  makeDecor('water_tank', 3, 12.2, 12.1, 0),
  makeDecor('old_door_leaning', 3, 10.6, 12.78, Math.PI),
  makeDecor('rug', 3, 8.0, 10.8, 0),
  makeDecor('spare_torch', 3, 8.22, 10.8, 0.8),
  makeDecor('wooden_stool', 3, 8.75, 10.95, 0.2),
  makeDecor('sofa', 3, 6.45, 11.6, Math.PI / 2),
  makeDecor('sofa', 3, 9.6, 12.52, Math.PI),
  makeDecor('wheelchair', 3, 6.48, 3.85, Math.PI * 0.25),
  makeDecor('bookshelf_glb', 3, 8.2, 1.25, 0),
];

export function createInitialCandles(): CandleState[] {
  return [
    // Floor 2 — Upper Floor (Master Bedroom candle lit at spawn + unlit dresser candle beside the Vintage Lighter!)
    { uid: 'candle_master', floor: 2, x: 1.4, z: 7.72, yOffset: 0.78, lit: true, label: 'Bedroom Candle' },
    { uid: 'candle_dresser', floor: 2, x: 2.62, z: 6.32, yOffset: 1.15, lit: false, label: 'Dresser Candle' },
    { uid: 'candle_upper_hall', floor: 2, x: 9.2, z: 12.15, yOffset: 0.0, lit: true, label: 'Hallway Pillar Candle' },
    { uid: 'candle_study', floor: 2, x: 12.22, z: 2.38, yOffset: 0.80, lit: false, label: 'Study Desk Candle' },
    { uid: 'candle_bathroom', floor: 2, x: 4.35, z: 1.38, yOffset: 0.975, lit: false, label: 'Washroom Candle' },
    // Floor 1 — Ground Floor (Foyer/Hall starts lit so atrium feels readable from stairs)
    { uid: 'candle_foyer', floor: 1, x: 9.65, z: 12.15, yOffset: 0.0, lit: true, label: 'Foyer Pillar Candle' },
    { uid: 'candle_parlor', floor: 1, x: 2.86, z: 9.22, yOffset: 0.78, lit: false, label: 'Parlor Table Candle' },
    { uid: 'candle_dining', floor: 1, x: 2.8, z: 2.8, yOffset: 0.80, lit: false, label: 'Dining Table Candle' },
    { uid: 'candle_kitchen', floor: 1, x: 15.5, z: 2.58, yOffset: 0.94, lit: false, label: 'Kitchen Counter Candle' },
    // Floor 0 — Basement
    { uid: 'candle_cellar', floor: 0, x: 4.4, z: 3.1, yOffset: 0.0, lit: false, label: 'Cellar Candle' },
    { uid: 'candle_boiler', floor: 0, x: 2.8, z: 9.6, yOffset: 0.0, lit: false, label: 'Boiler Room Candle' },
    // Floor 3 — Attic
    { uid: 'candle_attic', floor: 3, x: 3.0, z: 1.42, yOffset: 0.78, lit: false, label: 'Attic Table Candle' },
    { uid: 'candle_shrine', floor: 3, x: 14.2, z: 1.55, yOffset: 0.76, lit: false, label: 'Shrine Candle' },
  ];
}

// Verified bare interior wall faces across all 4 floors (zero overlapping furniture or sconces)
export const WALL_CODE_CLUE_SPOTS: ReadonlyArray<WallCodeClue> = [
  { floor: 0, x: 1.02, z: 1.5, rotY: Math.PI / 2, roomId: 'cellar' },
  { floor: 0, x: 7.5, z: 1.02, rotY: 0, roomId: 'cellar' },
  { floor: 0, x: 6.02, z: 10.5, rotY: Math.PI / 2, roomId: 'hall_down' },
  { floor: 1, x: 1.02, z: 1.5, rotY: Math.PI / 2, roomId: 'dining' },
  { floor: 1, x: 10.98, z: 1.5, rotY: -Math.PI / 2, roomId: 'clock_hall' },
  { floor: 1, x: 12.02, z: 1.5, rotY: Math.PI / 2, roomId: 'kitchen' },
  { floor: 2, x: 1.02, z: 1.5, rotY: Math.PI / 2, roomId: 'bathroom' },
  { floor: 2, x: 5.98, z: 1.5, rotY: -Math.PI / 2, roomId: 'bathroom' },
  { floor: 2, x: 5.98, z: 3.5, rotY: -Math.PI / 2, roomId: 'bathroom' },
  { floor: 3, x: 4.98, z: 1.5, rotY: -Math.PI / 2, roomId: 'attic_storage' },
  { floor: 3, x: 4.5, z: 1.02, rotY: 0, roomId: 'attic_storage' },
  { floor: 3, x: 6.02, z: 1.5, rotY: Math.PI / 2, roomId: 'attic_beams' },
];

