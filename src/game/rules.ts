import {
  CELL_SIZE,
  CREAK_FLOOR_COORDS,
  ENTITY_PATROL_WAYPOINTS,
  ENTITY_SPAWN,
  EXIT_CENTER_X,
  EXIT_DOOR_Z,
  FLOOR_HEIGHT,
  GROUND_FLOOR,
  ITEM_SPAWN_ANCHORS,
  MANSION_DECOR_PROPS,
  MANSION_ROOMS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_SPAWN,
  STAIR_Z_MAX,
  STAIR_Z_MIN,
  WALL_CODE_CLUE_SPOTS,
  WALL_SCONCES,
  createInitialBearTraps,
  createInitialCandles,
  createInitialDoors,
  createInitialFixtures,
  createInitialNoiseTraps,
  createMapFloors,
  floorToY,
  getFloorHeightAt,
  getRoomAt,
  getRoomName,
  isStair01,
  isStair12,
  isStair23,
  isStairCoordOnFloor,
} from './map';
import { findPathBFS, hasLineOfSight, isWalkableForEntity } from './pathfinding';
import {
  FloorIndex,
  GameSettings,
  HudSnapshot,
  ITEM_CATALOG,
  InputState,
  InteractionPrompt,
  ItemId,
  WorldFixture,
  WorldItem,
  WorldState,
  countUnlockedLocks,
  isExitFullyUnlocked,
} from './types';

export const PLAYER_RADIUS = 0.15;
export const ENTITY_RADIUS = 0.31;
export const INTERACT_DISTANCE = 1.15;
export const CATCH_DISTANCE = 0.85;
export const BASE_ENTITY_SPEED = 1.08;
export const BASE_PLAYER_SPEED = 2.35;
export const BASE_SPRINT_SPEED = 3.35;
export const BASE_CROUCH_SPEED = 1.38;
export const DRAWER_TRAY_OFFSET = 0.18;
export const DRAWER_SECTION_LABELS = ['Top (1)', 'Middle (2)', 'Bottom (3)'] as const;

export function getDrawerSections(f: WorldFixture): [boolean, boolean, boolean] {
  if (Array.isArray(f.sectionsOpened) && f.sectionsOpened.length === 3) {
    return [Boolean(f.sectionsOpened[0]), Boolean(f.sectionsOpened[1]), Boolean(f.sectionsOpened[2])];
  }
  const initial: [boolean, boolean, boolean] = [Boolean(f.opened), Boolean(f.opened), Boolean(f.opened)];
  f.sectionsOpened = initial;
  return [...initial] as [boolean, boolean, boolean];
}

export function getAimedDrawerSection(p: WorldState['player'], horizDistTiles = 0.72): 0 | 1 | 2 {
  const eyeRelY = p.crouching ? 0.84 : 1.66;
  const distMeters = Math.max(0.45, Math.min(2.6, horizDistTiles * CELL_SIZE));
  const hitY = eyeRelY + Math.tan(p.pitch) * distMeters;
  if (hitY >= 0.74) return 0;
  if (hitY >= 0.44) return 1;
  return 2;
}

export function toggleDrawerSection(world: WorldState, fixtureUid: string, section: 0 | 1 | 2): boolean {
  const f = world.fixtures.find((fix) => fix.uid === fixtureUid && fix.type === 'drawer_cabinet');
  if (!f) return false;

  const sections = getDrawerSections(f);
  sections[section] = !sections[section];
  f.sectionsOpened = sections;
  f.opened = sections[0] || sections[1] || sections[2];

  const trayX = f.x + Math.sin(f.rotationY) * DRAWER_TRAY_OFFSET;
  const trayZ = f.z + Math.cos(f.rotationY) * DRAWER_TRAY_OFFSET;

  if (sections[section]) {
    let foundName: string | null = null;
    world.items.forEach((it) => {
      if (it.hiddenIn === f.uid && (it.hiddenSection ?? 1) === section) {
        it.hiddenIn = undefined;
        it.hiddenSection = section;
        it.floor = f.floor;
        it.x = trayX;
        it.z = trayZ;
        it.roomId = f.roomId;
        foundName = ITEM_CATALOG[it.itemId].name;
      }
    });
    world.pendingAudio.push({ type: 'drawer_open', volume: 0.72 });
    emitNoise(world, f.floor, f.x, f.z, 9.0, 'drawer');
    if (foundName) {
      setStatus(world, `Found ${foundName}.`, 2.0);
    }
  } else {
    world.items.forEach((it) => {
      if (
        !it.hiddenIn &&
        it.uid !== world.player.heldItemUid &&
        it.floor === f.floor &&
        (it.hiddenSection ?? 1) === section &&
        Math.hypot(it.x - trayX, it.z - trayZ) < 0.42
      ) {
        it.hiddenIn = f.uid;
        it.hiddenSection = section;
      }
    });
    world.pendingAudio.push({ type: 'drawer_close', volume: 0.65 });
    emitNoise(world, f.floor, f.x, f.z, 7.6, 'drawer');
  }
  return true;
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function generateExitCode(rng: () => number): string {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const s = shuffle(digits, rng);
  return `${s[0]}${s[1]}${s[2]}${s[3]}`;
}

export function createInitialWorldState(settings: GameSettings, seed = 1337): WorldState {
  const rng = createRng(seed);
  const floors = createMapFloors();
  const doors = createInitialDoors(floors);
  const fixtures = createInitialFixtures();
  const noiseTraps = createInitialNoiseTraps();
  const bearTraps = createInitialBearTraps();
  const creakTiles = new Set<string>(CREAK_FLOOR_COORDS.map(([f, x, z]) => `${f}:${x},${z}`));
  const exitDoorCode = generateExitCode(rng);
  const wallCodeClue = { ...WALL_CODE_CLUE_SPOTS[Math.floor(rng() * WALL_CODE_CLUE_SPOTS.length)] };

  let uidCounter = 1;
  const makeItem = (
    itemId: ItemId,
    floor: FloorIndex,
    x: number,
    z: number,
    roomId: WorldItem['roomId'],
    hiddenIn?: string,
    hiddenSection?: 0 | 1 | 2
  ): WorldItem => ({
    uid: `item_${uidCounter++}`,
    itemId,
    floor,
    x,
    z,
    hiddenIn,
    hiddenSection,
    roomId,
    bobSeed: rng() * Math.PI * 2,
  });

  const items: WorldItem[] = [];

  // High-tier escape items inside locked / buried spots across all 3 floors + backyard
  const safeFix = fixtures.find((f) => f.uid === 'safe_study')!;
  const crateFix = fixtures.find((f) => f.uid === 'crate_attic')!;
  const chestFix = fixtures.find((f) => f.uid === 'chest_cellar')!;
  const gunChestFix = fixtures.find((f) => f.uid === 'chest_gun')!;
  const digFix = fixtures.find((f) => f.uid === 'dig_courtyard')!;
  items.push(makeItem('keypad_code', safeFix.floor, safeFix.x, safeFix.z, safeFix.roomId, safeFix.uid));
  items.push(makeItem('crowbar', crateFix.floor, crateFix.x, crateFix.z, crateFix.roomId, crateFix.uid));
  items.push(makeItem('master_key', chestFix.floor, chestFix.x, chestFix.z, chestFix.roomId, chestFix.uid));
  items.push(makeItem('gun', gunChestFix.floor, gunChestFix.x, gunChestFix.z, gunChestFix.roomId, gunChestFix.uid));
  items.push(makeItem('padlock_key', digFix.floor, digFix.x, digFix.z, digFix.roomId, digFix.uid));

  // Hammer starts hidden inside one of the 3 Master Bedroom drawer sections!
  const masterDrawer = fixtures.find((f) => f.uid === 'drawer_master')!;
  const masterSection = (Math.floor(rng() * 3) as 0 | 1 | 2);
  items.push(
    makeItem(
      'hammer',
      masterDrawer.floor,
      masterDrawer.x + Math.sin(masterDrawer.rotationY) * DRAWER_TRAY_OFFSET,
      masterDrawer.z + Math.cos(masterDrawer.rotationY) * DRAWER_TRAY_OFFSET,
      masterDrawer.roomId,
      masterDrawer.uid,
      masterSection
    )
  );

  // Remaining tools & supplies hidden inside shuffled drawer sections (0=Top, 1=Middle, 2=Bottom) across all 4 floors
  const otherDrawers = shuffle(
    fixtures.filter((f) => f.type === 'drawer_cabinet' && f.uid !== masterDrawer.uid),
    rng
  );

  // Place the Vintage Lighter visibly right on top of the Master Bedroom dresser where the player spawns!
  const lighterItem = makeItem(
    'lighter',
    masterDrawer.floor,
    masterDrawer.x + 0.16,
    masterDrawer.z,
    masterDrawer.roomId
  );
  lighterItem.yOffset = 1.15;
  items.push(lighterItem);

  const drawerItems: ItemId[] = [
    'shovel',
    'wire_cutters',
    'safe_key',
    'ammo',
    'ammo',
    'ammo',
    'ammo',
    'ward_flare',
    'ward_flare',
    'battery',
    'battery',
    'glass_bottle',
    'glass_bottle',
  ];

  // Reserve at least 4 drawer cabinets completely empty (use at most 9 of the 13 non-master drawers).
  const usableDrawerCount = Math.min(9, otherDrawers.length);
  const usedSectionsByDrawer = new Map<string, number[]>();

  for (let i = 0; i < drawerItems.length; i++) {
    if (usableDrawerCount > 0) {
      const d = otherDrawers[i % usableDrawerCount];
      const used = usedSectionsByDrawer.get(d.uid) ?? [];
      let sec = Math.floor(rng() * 3) as 0 | 1 | 2;
      if (used.includes(sec)) {
        sec = (((used[used.length - 1] ?? 0) + 1) % 3) as 0 | 1 | 2;
        if (used.includes(sec)) {
          sec = ([0, 1, 2].find((s) => !used.includes(s)) ?? 0) as 0 | 1 | 2;
        }
      }
      used.push(sec);
      usedSectionsByDrawer.set(d.uid, used);
      items.push(
        makeItem(
          drawerItems[i],
          d.floor,
          d.x + Math.sin(d.rotationY) * DRAWER_TRAY_OFFSET,
          d.z + Math.cos(d.rotationY) * DRAWER_TRAY_OFFSET,
          d.roomId,
          d.uid,
          sec
        )
      );
    } else {
      const fallback = ITEM_SPAWN_ANCHORS[i % ITEM_SPAWN_ANCHORS.length];
      items.push(makeItem(drawerItems[i], fallback.floor, fallback.x, fallback.z, fallback.roomId));
    }
  }

  return {
    phase: 'playing',
    settings: { ...settings },
    seed,
    mapWidth: MAP_WIDTH,
    mapHeight: MAP_HEIGHT,
    floors,
    rooms: MANSION_ROOMS,
    doors,
    noiseTraps,
    bearTraps,
    candles: createInitialCandles(),
    sconces: WALL_SCONCES,
    creakTiles,
    fixtures,
    items,
    locks: {
      planksRemoved: false,
      alarmDisabled: false,
      padlockOpened: false,
      keypadUnlocked: false,
      deadboltUnlocked: false,
    },
    player: {
      floor: PLAYER_SPAWN.floor,
      x: PLAYER_SPAWN.x,
      z: PLAYER_SPAWN.z,
      y: getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.floor),
      angle: PLAYER_SPAWN.angle,
      pitch: 0,
      crouching: false,
      flashlightOn: true,
      battery: 100,
      stamina: 100,
      heldItemUid: null,
      hidingInFixtureUid: null,
      bobPhase: 0,
      stepDistance: 0,
      noiseLevel: 0,
      screenShake: 0,
      hurtFlash: 0,
      flareFlash: 0,
      knownCode: exitDoorCode,
      hasSeenCode: false,
      discoveredRooms: ['master'],
      currentRoom: 'master',
      trappedTimer: 0,
      trappedInUid: null,
      gunAmmo: 0,
      gunFireCooldown: 0,
      gunRecoil: 0,
    },
    entity: {
      floor: ENTITY_SPAWN.floor,
      x: ENTITY_SPAWN.x,
      z: ENTITY_SPAWN.z,
      y: getFloorHeightAt(ENTITY_SPAWN.x, ENTITY_SPAWN.z, ENTITY_SPAWN.floor),
      dirX: -1,
      dirZ: 0,
      mode: settings.entityEnabled ? 'patrol' : 'disabled',
      targetFloor: ENTITY_PATROL_WAYPOINTS[0].floor,
      targetX: ENTITY_PATROL_WAYPOINTS[0].x,
      targetZ: ENTITY_PATROL_WAYPOINTS[0].z,
      waypointIndex: 0,
      path: [],
      repathTimer: 0,
      modeTimer: 0,
      telegraphTimer: 0,
      stunTimer: 0,
      sawPlayerHideIn: null,
      footstepTimer: 0.45,
      stepCount: 0,
      distToPlayer: 15,
      alertness: 0,
      seesPlayer: false,
      ambientLaughTimer: 11.0 + rng() * 14.0,
    },
    stats: {
      day: 1,
      elapsedSeconds: 0,
      itemsFound: 0,
      locksOpened: 0,
      timesCaught: 0,
      timesHidden: 0,
      flaresUsed: 0,
      bottlesThrown: 0,
    },
    lastNoise: null,
    statusMessage: '',
    statusTimer: 3.6,
    caughtReason: '',
    caughtTimer: 0,
    pendingAudio: [],
    exitDoorCode,
    wallCodeClue,
    keypadOpen: false,
    totalTicks: 0,
    cutscene: {
      kind: 'none',
      timer: 0,
      duration: 0,
      eyelidClose: 0,
      hitFlash: 0,
      originX: PLAYER_SPAWN.x,
      originZ: PLAYER_SPAWN.z,
      originY: getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.floor),
      originAngle: PLAYER_SPAWN.angle,
      grannyStartDist: 2.0,
    },
    animateCutscenes: false,
  };
}

export function startWakeCutscene(world: WorldState): void {
  world.cutscene = {
    kind: 'wake',
    timer: 0,
    duration: 2.55,
    eyelidClose: 1.0,
    hitFlash: 0,
    originX: PLAYER_SPAWN.x,
    originZ: PLAYER_SPAWN.z,
    originY: getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.floor),
    originAngle: PLAYER_SPAWN.angle,
    grannyStartDist: 0,
  };
  world.player.crouching = false;
  world.player.pitch = 0;
  world.pendingAudio.push({ type: 'wake_gasp', volume: 0.72 });
}

export function startEscapeCutscene(world: WorldState): void {
  const exitDoor = world.doors['1:7,13'] ?? world.doors['1:8,13'];
  if (exitDoor) exitDoor.open = true;
  world.player.hidingInFixtureUid = null;
  world.player.trappedTimer = 0;
  world.player.trappedInUid = null;
  world.player.crouching = false;
  world.player.pitch = 0;
  world.cutscene = {
    kind: 'escape',
    timer: 0,
    duration: 3.9,
    eyelidClose: 0,
    hitFlash: 0,
    originX: EXIT_CENTER_X,
    originZ: EXIT_DOOR_Z - 0.95,
    originY: floorToY(GROUND_FLOOR),
    originAngle: Math.PI / 2,
    grannyStartDist: 3.6,
  };
  world.pendingAudio.push({ type: 'door_open', volume: 0.9 });
  world.pendingAudio.push({ type: 'escape_win', volume: 0.95 });
  world.statusMessage = '';
  world.statusTimer = 0;
}

export function setStatus(world: WorldState, msg: string, duration = 3.0): void {
  world.statusMessage = msg;
  world.statusTimer = duration;
}

export function getHeldItem(world: WorldState): WorldItem | null {
  if (!world.player.heldItemUid) return null;
  return world.items.find((it) => it.uid === world.player.heldItemUid) ?? null;
}

function circleIntersectsRect(
  cx: number,
  cz: number,
  r: number,
  x1: number,
  x2: number,
  z1: number,
  z2: number
): boolean {
  const closestX = cx < x1 ? x1 : cx > x2 ? x2 : cx;
  const closestZ = cz < z1 ? z1 : cz > z2 ? z2 : cz;
  const dx = cx - closestX;
  const dz = cz - closestZ;
  return dx * dx + dz * dz < r * r;
}

function circleIntersectsOrientedBox(
  cx: number,
  cz: number,
  radius: number,
  bx: number,
  bz: number,
  rotY: number,
  halfX: number,
  halfZ: number
): boolean {
  const dx = cx - bx;
  const dz = cz - bz;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return circleIntersectsRect(lx, lz, radius, -halfX, halfX, -halfZ, halfZ);
}

function getCrawlwayOrientH(grid: number[][], gx: number, gz: number): boolean {
  const nVal = gz > 0 ? grid[gz - 1][gx] : 0;
  const sVal = gz < grid.length - 1 ? grid[gz + 1][gx] : 0;
  const eVal = gx < grid[0].length - 1 ? grid[gz][gx + 1] : 0;
  const wVal = gx > 0 ? grid[gz][gx - 1] : 0;
  const nWall = nVal >= 1 && nVal <= 9 && nVal !== 7;
  const sWall = sVal >= 1 && sVal <= 9 && sVal !== 7;
  const isWalk = (v: number) => v === 0 || v === 11 || v === 13;
  const horizOpen = isWalk(wVal) || isWalk(eVal);
  const vertOpen = isWalk(nVal) || isWalk(sVal);
  return horizOpen && !vertOpen ? true : vertOpen && !horizOpen ? false : Boolean(nWall || sWall);
}

const STAIR_DEFS: ReadonlyArray<{ x1: number; x2: number; lower: FloorIndex; upper: FloorIndex }> = [
  { x1: 10, x2: 10, lower: 0, upper: 1 },
  { x1: 7, x2: 8, lower: 1, upper: 2 },
  { x1: 11, x2: 11, lower: 2, upper: 3 },
];

export function canCircleStand(
  world: WorldState,
  floor: FloorIndex,
  x: number,
  z: number,
  radius: number,
  asEntity: boolean,
  crouching = false
): boolean {
  // Solid stair side-railings & Floor-1 Basement pit guardrail prevent BOTH player and Granny from clipping sideways off stairs!
  for (let i = 0; i < STAIR_DEFS.length; i++) {
    const s = STAIR_DEFS[i];
    if (floor !== s.lower && floor !== s.upper) continue;
    if (
      circleIntersectsRect(x, z, radius, s.x1 - 0.04, s.x1 + 0.05, STAIR_Z_MIN + 0.03, STAIR_Z_MAX + 0.97) ||
      circleIntersectsRect(x, z, radius, s.x2 + 1 - 0.05, s.x2 + 1 + 0.04, STAIR_Z_MIN + 0.03, STAIR_Z_MAX + 0.97)
    ) {
      return false;
    }
    // Protect Ground Floor (1) south rim of Basement stairwell pit (x=10, z=8) so nobody drops onto STAIR01 from the back
    if (s.lower === 0 && floor === 1 && z >= STAIR_Z_MAX + 0.55) {
      if (circleIntersectsRect(x, z, radius, s.x1 - 0.04, s.x2 + 1.04, STAIR_Z_MAX + 0.94, STAIR_Z_MAX + 1.05)) {
        return false;
      }
    }
  }

  if (asEntity) {
    const offsets: Array<[number, number]> = [
      [-radius, -radius],
      [radius, -radius],
      [-radius, radius],
      [radius, radius],
    ];
    for (let i = 0; i < 4; i++) {
      const cx = Math.floor(x + offsets[i][0]);
      const cz = Math.floor(z + offsets[i][1]);
      if (!isWalkableForEntity(world.floors, floor, cx, cz)) return false;
    }
    return true;
  }

  const grid = world.floors[floor];
  if (!grid) return false;
  const h = grid.length;
  const w = grid[0].length;
  const gxMin = Math.floor(x - radius - 0.02);
  const gxMax = Math.floor(x + radius + 0.02);
  const gzMin = Math.floor(z - radius - 0.02);
  const gzMax = Math.floor(z + radius + 0.02);

  for (let gz = gzMin; gz <= gzMax; gz++) {
    for (let gx = gxMin; gx <= gxMax; gx++) {
      if (gz < 0 || gz >= h || gx < 0 || gx >= w) return false;
      let tile = grid[gz][gx];
      // Resolve cross-floor stair entry/exit tiles smoothly so players never snag at stair top/bottom threshold
      for (let si = 0; si < STAIR_DEFS.length; si++) {
        const s = STAIR_DEFS[si];
        if ((floor === s.lower || floor === s.upper) && gx >= s.x1 && gx <= s.x2 && x >= s.x1 && x <= s.x2 + 1) {
          if (gz === STAIR_Z_MIN - 1 && z >= STAIR_Z_MIN - 0.25 && z <= STAIR_Z_MIN + 0.65) {
            tile = world.floors[s.upper][gz][gx];
          } else if (gz === STAIR_Z_MAX + 1 && z >= STAIR_Z_MAX + 0.35 && z <= STAIR_Z_MAX + 1.25 && floor === s.lower) {
            tile = world.floors[s.lower][gz][gx];
          }
        }
      }
      if (tile === 0 || tile === 11) continue;

      if (tile === 7) {
        const door = world.doors[`${floor}:${gx},${gz}`];
        if (!door) {
          if (circleIntersectsRect(x, z, radius, gx, gx + 1, gz, gz + 1)) return false;
          continue;
        }
        if (door.isSecretBookcase) {
          if (!door.open || door.openAmount < 0.72) {
            const blocked =
              door.orientation === 'h'
                ? circleIntersectsRect(x, z, radius, gx, gx + 1, gz + 0.41, gz + 0.59)
                : circleIntersectsRect(x, z, radius, gx + 0.41, gx + 0.59, gz, gz + 1);
            if (blocked) return false;
          }
          continue;
        }

        // Hinged door: exact infill jamb piers (matching doorW = 1.18m / 2.6m cell) + thin door leaf slab!
        if (door.orientation === 'h') {
          if (
            circleIntersectsRect(x, z, radius, gx, gx + 0.273, gz + 0.29, gz + 0.71) ||
            circleIntersectsRect(x, z, radius, gx + 0.727, gx + 1, gz + 0.29, gz + 0.71)
          ) {
            return false;
          }
          if ((!door.open || door.openAmount < 0.45) && circleIntersectsRect(x, z, radius, gx + 0.27, gx + 0.73, gz + 0.46, gz + 0.54)) {
            return false;
          }
        } else {
          if (
            circleIntersectsRect(x, z, radius, gx + 0.29, gx + 0.71, gz, gz + 0.273) ||
            circleIntersectsRect(x, z, radius, gx + 0.29, gx + 0.71, gz + 0.727, gz + 1)
          ) {
            return false;
          }
          if ((!door.open || door.openAmount < 0.45) && circleIntersectsRect(x, z, radius, gx + 0.46, gx + 0.54, gz + 0.27, gz + 0.73)) {
            return false;
          }
        }
        continue;
      }

      if (tile === 13) {
        // Low crouch-only tunnel: ALWAYS block exact solid side walls (1.08m inner tunnel width) so player never clips out of walls!
        const orientH = getCrawlwayOrientH(grid, gx, gz);
        if (orientH) {
          if (
            circleIntersectsRect(x, z, radius, gx, gx + 1, gz, gz + 0.292) ||
            circleIntersectsRect(x, z, radius, gx, gx + 1, gz + 0.708, gz + 1)
          ) {
            return false;
          }
          if (!crouching && circleIntersectsRect(x, z, radius, gx + 0.08, gx + 0.92, gz + 0.29, gz + 0.71)) {
            return false;
          }
        } else {
          if (
            circleIntersectsRect(x, z, radius, gx, gx + 0.292, gz, gz + 1) ||
            circleIntersectsRect(x, z, radius, gx + 0.708, gx + 1, gz, gz + 1)
          ) {
            return false;
          }
          if (!crouching && circleIntersectsRect(x, z, radius, gx + 0.29, gx + 0.71, gz + 0.08, gz + 0.92)) {
            return false;
          }
        }
        continue;
      }

      // Solid walls & open void tiles
      if (circleIntersectsRect(x, z, radius, gx, gx + 1, gz, gz + 1)) {
        return false;
      }
    }
  }

  // Solid decorative furniture & props
  for (let i = 0; i < MANSION_DECOR_PROPS.length; i++) {
    const prop = MANSION_DECOR_PROPS[i];
    if (prop.floor !== floor || prop.halfX === undefined || prop.halfZ === undefined) continue;
    if (circleIntersectsOrientedBox(x, z, radius, prop.x, prop.z, prop.rotY, prop.halfX, prop.halfZ)) {
      return false;
    }
  }

  // Solid interactive fixtures (wardrobes, enlarged Gothic bed/sofas, tables, safes, crates, chests, 3-section drawers)
  const hidingUid = world.player.hidingInFixtureUid;
  for (let i = 0; i < world.fixtures.length; i++) {
    const f = world.fixtures[i];
    if (f.floor !== floor || f.uid === hidingUid) continue;
    let hx = 0;
    let hz = 0;
    if (f.type === 'wardrobe') {
      hx = 0.24;
      hz = 0.14;
    } else if (f.type === 'bed') {
      if (f.uid === 'bed_master' || f.uid === 'bed_attic' || f.uid === 'bed_eaves') {
        hx = 0.42;
        hz = 0.31;
      } else {
        hx = 0.36;
        hz = 0.14;
      }
    } else if (f.type === 'table') {
      hx = 0.32;
      hz = 0.17;
    } else if (f.type === 'safe') {
      hx = 0.16;
      hz = 0.14;
    } else if (f.type === 'crate') {
      hx = 0.18;
      hz = 0.17;
    } else if (f.type === 'chest') {
      hx = 0.2;
      hz = 0.13;
    } else if (f.type === 'drawer_cabinet') {
      hx = 0.28;
      hz = 0.16;
    } else {
      continue;
    }
    if (circleIntersectsOrientedBox(x, z, radius, f.x, f.z, f.rotationY, hx, hz)) {
      return false;
    }
  }

  return true;
}

function resolveStuckPlayer(world: WorldState): void {
  const p = world.player;
  if (p.hidingInFixtureUid || canCircleStand(world, p.floor, p.x, p.z, PLAYER_RADIUS, false, p.crouching)) {
    return;
  }
  const floorsToTry: FloorIndex[] = [p.floor];
  if (p.floor === 0) floorsToTry.push(1);
  else if (p.floor === 1) floorsToTry.push(0, 2);
  else if (p.floor === 2) floorsToTry.push(1, 3);
  else floorsToTry.push(2);

  for (const tf of floorsToTry) {
    for (const r of [0.05, 0.11, 0.18, 0.28, 0.40, 0.52]) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const cx = p.x + Math.cos(ang) * r;
        const cz = p.z + Math.sin(ang) * r;
        if (canCircleStand(world, tf, cx, cz, PLAYER_RADIUS, false, p.crouching)) {
          p.floor = tf;
          p.x = cx;
          p.z = cz;
          p.y = getFloorHeightAt(cx, cz, tf);
          return;
        }
      }
    }
  }
}

export function moveWithCollision(
  world: WorldState,
  floor: FloorIndex,
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  asEntity = false,
  crouching = false
): { x: number; z: number; floor: FloorIndex; y: number } {
  let nx = x;
  let nz = z;
  const xOk = canCircleStand(world, floor, nx + dx, nz, radius, asEntity, crouching);
  if (xOk) {
    nx += dx;
  } else if (!asEntity && Math.abs(dx) > 0.0005 && Math.abs(dz) < Math.abs(dx) * 0.65) {
    // Smooth doorway / crawlway corner slide assist: probe up to 0.20 grid units for an open gap
    const slideStep = Math.min(0.06, Math.abs(dx) * 0.9 + 0.025);
    let slid = false;
    for (const probe of [0.055, -0.055, 0.11, -0.11, 0.16, -0.16, 0.2, -0.2]) {
      if (canCircleStand(world, floor, nx + dx, nz + probe, radius, false, crouching)) {
        const sign = Math.sign(probe);
        if (Math.abs(probe) <= slideStep) {
          nx += dx;
          nz += probe;
          slid = true;
        } else if (canCircleStand(world, floor, nx, nz + sign * slideStep, radius, false, crouching)) {
          nz += sign * slideStep;
          slid = true;
        }
        if (slid) break;
      }
    }
  }

  const zOk = canCircleStand(world, floor, nx, nz + dz, radius, asEntity, crouching);
  if (zOk) {
    nz += dz;
  } else if (!asEntity && Math.abs(dz) > 0.0005 && Math.abs(dx) < Math.abs(dz) * 0.65) {
    const slideStep = Math.min(0.06, Math.abs(dz) * 0.9 + 0.025);
    let slid = false;
    for (const probe of [0.055, -0.055, 0.11, -0.11, 0.16, -0.16, 0.2, -0.2]) {
      if (canCircleStand(world, floor, nx + probe, nz + dz, radius, false, crouching)) {
        const sign = Math.sign(probe);
        if (Math.abs(probe) <= slideStep) {
          nx += probe;
          nz += dz;
          slid = true;
        } else if (canCircleStand(world, floor, nx + sign * slideStep, nz, radius, false, crouching)) {
          nx += sign * slideStep;
          slid = true;
        }
        if (slid) break;
      }
    }
  }

  // Strictly clamp lateral position inside stair railings whenever already climbing a staircase (both player & Granny)
  for (let i = 0; i < STAIR_DEFS.length; i++) {
    const s = STAIR_DEFS[i];
    if (floor !== s.lower && floor !== s.upper) continue;
    if (x >= s.x1 - 0.04 && x <= s.x2 + 1.04 && z >= STAIR_Z_MIN + 0.04 && z <= STAIR_Z_MAX + 0.96) {
      const minX = s.x1 + radius + 0.05;
      const maxX = s.x2 + 1 - radius - 0.05;
      if (nx < minX) nx = minX;
      if (nx > maxX) nx = maxX;
    }
  }

  let newFloor: FloorIndex = floor;
  let newY = floorToY(floor);
  const onStair01 = isStair01(nx, nz) && (floor === 0 || floor === 1);
  const onStair12 = isStair12(nx, nz) && (floor === 1 || floor === 2);
  const onStair23 = isStair23(nx, nz) && (floor === 2 || floor === 3);

  const stairMidZ = (STAIR_Z_MIN + STAIR_Z_MAX + 1) * 0.5;
  if (onStair01) {
    newY = getFloorHeightAt(nx, nz, floor);
    newFloor = newY >= FLOOR_HEIGHT * -0.5 ? 1 : 0;
  } else if (onStair12) {
    newY = getFloorHeightAt(nx, nz, floor);
    newFloor = newY >= FLOOR_HEIGHT * 0.5 ? 2 : 1;
  } else if (onStair23) {
    newY = getFloorHeightAt(nx, nz, floor);
    newFloor = newY >= FLOOR_HEIGHT * 1.5 ? 3 : 2;
  } else if (isStair01(x, z) && (floor === 0 || floor === 1)) {
    // Exited Basement Staircase cleanly onto either north (ground floor) or south (basement) landing
    newFloor = nz < stairMidZ ? 1 : 0;
    newY = floorToY(newFloor);
  } else if (isStair12(x, z) && (floor === 1 || floor === 2)) {
    // Exited Main Grand Staircase cleanly onto either north (upper) or south (ground) landing
    newFloor = nz < stairMidZ ? 2 : 1;
    newY = floorToY(newFloor);
  } else if (isStair23(x, z) && (floor === 2 || floor === 3)) {
    // Exited Attic Staircase cleanly onto either north (attic) or south (upper) landing
    newFloor = nz < stairMidZ ? 3 : 2;
    newY = floorToY(newFloor);
  }

  return { x: nx, z: nz, floor: newFloor, y: newY };
}

const LOUD_IMPACT_SOURCES = new Set<string>([
  'item_drop',
  'swap_drop',
  'bottle_shatter',
  'falling_cans',
  'crate_break',
  'chest_pry',
  'door_plank',
  'creak',
  'secret_bookcase',
  'wire_snip',
  'door_rattle',
  'door',
  'drawer_open',
  'drawer_close',
  'dig_dirt',
  'bear_trap_snap',
  'gun_shot',
]);

export function emitNoise(
  world: WorldState,
  floor: FloorIndex,
  x: number,
  z: number,
  radius: number,
  source: string
): void {
  world.lastNoise = { floor, x, z, radius, age: 0, source };
  const visualBoost = Math.min(1, radius / 9.5);
  world.player.noiseLevel = Math.max(world.player.noiseLevel, visualBoost);

  if (!world.settings.entityEnabled) return;
  const e = world.entity;
  if (e.mode === 'disabled' || e.mode === 'stunned' || e.mode === 'chase') return;

  const isHouseWideImpact =
    LOUD_IMPACT_SOURCES.has(source) && world.settings.hearingMultiplier >= 0.4;
  const effectiveRadius = radius * world.settings.hearingMultiplier * 1.15;
  const onSameStair =
    (isStair01(x, z) && isStair01(e.x, e.z)) ||
    (isStair12(x, z) && isStair12(e.x, e.z)) ||
    (isStair23(x, z) && isStair23(e.x, e.z));
  const floorPenalty = e.floor === floor || onSameStair ? 0 : Math.abs(e.floor - floor) === 1 ? 1.4 : 3.2;
  const dist = Math.hypot(e.x - x, e.z - z) + floorPenalty;
  if (isHouseWideImpact || dist <= effectiveRadius) {
    const wasCalm = e.mode === 'patrol' || e.mode === 'search';
    e.mode = 'investigate';
    e.targetFloor = floor;
    e.targetX = x;
    e.targetZ = z;
    e.modeTimer = isHouseWideImpact ? 34.0 : 12.5;
    e.path = findPathBFS(world.floors, e.floor, e.x, e.z, floor, x, z);
    e.repathTimer = 0.35;
    e.alertness = Math.max(e.alertness, isHouseWideImpact ? 0.84 : 0.68);
    if (wasCalm && (isHouseWideImpact || source === 'sprint')) {
      const pan = panFromWorldPos(world.player.x, world.player.z, world.player.angle, e.x, e.z);
      world.pendingAudio.push({ type: 'granny_heard', pan, volume: isHouseWideImpact ? 0.68 : 0.42 });
    }
  }
}

export function findNearestInteractable(
  world: WorldState,
  maxDist = INTERACT_DISTANCE
): InteractionPrompt | null {
  const p = world.player;
  if (p.trappedTimer > 0 && p.trappedInUid) {
    return {
      kind: 'trap',
      label: 'Bear Trap!',
      sublabel: 'Tap fast to pry the jaws open',
      actionText: 'Pull Free',
      targetId: p.trappedInUid,
      canAct: true,
      distance: 0,
    };
  }
  if (p.hidingInFixtureUid) {
    const f = world.fixtures.find((fix) => fix.uid === p.hidingInFixtureUid);
    return {
      kind: 'unhide',
      label: f?.label ?? 'Hiding Spot',
      sublabel: 'Look out carefully before stepping out',
      actionText: 'Leave',
      targetId: p.hidingInFixtureUid,
      canAct: true,
      distance: 0,
    };
  }

  const held = getHeldItem(world);
  const lookX = Math.cos(p.angle);
  const lookZ = Math.sin(p.angle);
  let best: InteractionPrompt | null = null;
  let bestScore = Infinity;

  const consider = (
    floor: FloorIndex,
    tx: number,
    tz: number,
    prompt: Omit<InteractionPrompt, 'distance'>,
    distLimit = maxDist,
    scorePenalty = 0,
    skipLos = false
  ) => {
    if (floor !== p.floor) return;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > distLimit) return;
    const dot = dist > 0.05 ? (dx * lookX + dz * lookZ) / dist : 1;
    if (dot < 0.84 && dist > 0.52) return;
    // Block prompts from bleeding through solid walls (e.g., drawers behind crawlspace walls)
    if (!skipLos && dist > 0.55) {
      const losOk = hasLineOfSight(world.floors, world.doors, p.floor, p.x, p.z, floor, tx, tz, distLimit + 0.4);
      if (!losOk) return;
    }
    const score = dist + (1 - Math.max(0, dot)) * 1.4 + scorePenalty;
    if (score < bestScore) {
      bestScore = score;
      best = { ...prompt, distance: dist };
    }
  };

  for (const it of world.items) {
    if (it.hiddenIn || it.uid === p.heldItemUid) continue;
    const meta = ITEM_CATALOG[it.itemId];
    const tabletopBonus = it.yOffset !== undefined && it.yOffset > 0.5 && p.pitch >= -0.28 ? -0.35 : 0;
    consider(
      it.floor,
      it.x,
      it.z,
      {
        kind: 'pickup',
        label: meta.name,
        sublabel: '',
        actionText:
          it.itemId === 'ammo'
            ? held?.itemId === 'gun'
              ? 'Load'
              : 'Need Gun'
            : held
            ? 'Swap'
            : 'Take',
        targetId: it.uid,
        canAct: true,
      },
      maxDist,
      tabletopBonus,
      tabletopBonus < 0
    );
  }

  for (const candle of world.candles) {
    if (candle.lit) continue;
    const candleDist = Math.hypot(candle.x - p.x, candle.z - p.z);
    const candleBonus =
      held?.itemId === 'lighter' && candle.yOffset > 0.5 && p.pitch >= -0.35 ? -0.45 : held?.itemId === 'lighter' ? -0.18 : 0;
    consider(
      candle.floor,
      candle.x,
      candle.z,
      {
        kind: 'candle',
        label: candle.label,
        sublabel: held?.itemId === 'lighter' ? 'Strike flame to illuminate room' : 'Needs Vintage Lighter',
        actionText: held?.itemId === 'lighter' ? 'Light' : 'Need Lighter',
        targetId: candle.uid,
        canAct: held?.itemId === 'lighter',
      },
      2.45,
      candleBonus,
      candleDist < 1.45
    );
  }

  // Random wall 4-digit escape code clue inspection
  if (world.wallCodeClue) {
    const wc = world.wallCodeClue;
    const wcDist = Math.hypot(wc.x - p.x, wc.z - p.z);
    if (wc.floor === p.floor && wcDist < 2.25) {
      consider(
        wc.floor,
        wc.x,
        wc.z,
        {
          kind: 'wall_code',
          label: 'Scrawled Wall Code',
          sublabel: p.hasSeenCode ? `Door Code: ${world.exitDoorCode}` : 'Four digits scratched into the wall',
          actionText: 'Read Code',
          targetId: 'wall_code',
          canAct: true,
        },
        2.25,
        -0.12,
        true
      );
    }
  }

  for (const key in world.doors) {
    const door = world.doors[key];
    const label = door.isSecretBookcase
      ? door.open
        ? 'Secret Passage (Open)'
        : 'Loose Bookcase'
      : door.isCellarDoor
      ? door.open
        ? 'Cellar Door (Open)'
        : 'Cellar Door'
      : door.open
      ? 'Weathered Door (Open)'
      : 'Weathered Door';
    const sublabel = door.isSecretBookcase
      ? door.open
        ? 'Slide shut to conceal'
        : 'Something slides behind it'
      : door.open
      ? 'Close to block sightlines'
      : 'Opens with a creak';
    consider(
      door.floor,
      door.x + 0.5,
      door.z + 0.5,
      {
        kind: 'door',
        label,
        sublabel,
        actionText: door.isSecretBookcase ? (door.open ? 'Slide Shut' : 'Push Book') : door.open ? 'Close' : 'Open',
        targetId: door.key,
        canAct: true,
      },
      maxDist,
      0,
      true
    );
  }

  for (const f of world.fixtures) {
    if (f.type === 'wardrobe' || f.type === 'bed' || f.type === 'table') {
      consider(f.floor, f.x, f.z, {
        kind: 'hide',
        label: f.label,
        sublabel:
          f.type === 'bed'
            ? 'Crawl under to hide'
            : f.type === 'table'
            ? 'Duck underneath to hide'
            : 'Slip inside in silence',
        actionText: 'Hide',
        targetId: f.uid,
        canAct: true,
      });
    } else if (f.type === 'safe') {
      if (f.opened) continue;
      const can = held?.itemId === 'safe_key';
      consider(f.floor, f.x, f.z, {
        kind: 'fixture',
        label: 'Iron Safe',
        sublabel: '',
        actionText: can ? 'Unlock' : 'Try',
        targetId: f.uid,
        canAct: true,
      });
    } else if (f.type === 'fuse_box') {
      if (f.opened) continue;
      const can = held?.itemId === 'wire_cutters';
      consider(f.floor, f.x, f.z, {
        kind: 'fixture',
        label: 'Alarm Fuse Box',
        sublabel: '',
        actionText: can ? 'Cut Wire' : 'Try',
        targetId: f.uid,
        canAct: true,
      });
    } else if (f.type === 'crate') {
      if (f.opened) continue;
      const can = held?.itemId === 'hammer';
      consider(f.floor, f.x, f.z, {
        kind: 'fixture',
        label: 'Nailed Crate',
        sublabel: '',
        actionText: can ? 'Pry Open' : 'Try',
        targetId: f.uid,
        canAct: true,
      });
    } else if (f.type === 'chest') {
      if (f.opened) continue;
      if (f.uid === 'chest_gun') {
        consider(f.floor, f.x, f.z, {
          kind: 'fixture',
          label: 'Metal Gun Box',
          sublabel: 'Heavy steel case holding a weapon',
          actionText: 'Open',
          targetId: f.uid,
          canAct: true,
        });
      } else {
        const can = held?.itemId === 'crowbar';
        consider(f.floor, f.x, f.z, {
          kind: 'fixture',
          label: 'Jammed Chest',
          sublabel: '',
          actionText: can ? 'Force Open' : 'Try',
          targetId: f.uid,
          canAct: true,
        });
      }
    } else if (f.type === 'drawer_cabinet') {
      const sections = getDrawerSections(f);
      const drawerDist = Math.hypot(f.x - p.x, f.z - p.z);
      const sec = getAimedDrawerSection(p, drawerDist);
      const secOpen = sections[sec];
      const secLabel = DRAWER_SECTION_LABELS[sec];
      const trayX = f.x + Math.sin(f.rotationY) * (secOpen ? DRAWER_TRAY_OFFSET : 0.12);
      const trayZ = f.z + Math.cos(f.rotationY) * (secOpen ? DRAWER_TRAY_OFFSET : 0.12);
      consider(
        f.floor,
        trayX,
        trayZ,
        {
          kind: 'fixture',
          label: `${f.label} · ${secLabel}`,
          sublabel: '',
          actionText: secOpen ? 'Close' : 'Open',
          targetId: `${f.uid}:${sec}`,
          canAct: true,
        },
        maxDist,
        secOpen ? 0.45 : 0
      );
    } else if (f.type === 'dig_spot') {
      if (f.opened) continue;
      const can = held?.itemId === 'shovel';
      consider(f.floor, f.x, f.z, {
        kind: 'fixture',
        label: 'Marked Dirt Mound',
        sublabel: '',
        actionText: can ? 'Dig' : 'Inspect',
        targetId: f.uid,
        canAct: true,
      });
    } else if (f.type === 'exit_door') {
      const locks = world.locks;
      let actionText = 'Try Door';

      if (isExitFullyUnlocked(locks)) {
        actionText = 'Escape';
      } else if (!locks.planksRemoved && held?.itemId === 'hammer') {
        actionText = 'Pry Planks';
      } else if (!locks.padlockOpened && held?.itemId === 'padlock_key') {
        actionText = 'Unlock Padlock';
      } else if (!locks.deadboltUnlocked && held?.itemId === 'master_key') {
        actionText = 'Unlock Deadbolt';
      } else if (!locks.keypadUnlocked) {
        actionText = 'Enter Code';
      }

      consider(
        f.floor,
        f.x,
        f.z + 0.3,
        {
          kind: 'exit',
          label: 'Front Exit Door',
          sublabel: '',
          actionText,
          targetId: f.uid,
          canAct: true,
        },
        1.22,
        0,
        true
      );
    }
  }

  for (const trap of world.bearTraps) {
    if (trap.armed) continue;
    consider(
      trap.floor,
      trap.x,
      trap.z,
      {
        kind: 'trap',
        label: trap.label,
        sublabel: 'Reset to snare her',
        actionText: 'Set Trap',
        targetId: trap.uid,
        canAct: true,
      },
      0.95
    );
  }

  return best;
}

export function dropOrThrowItem(world: WorldState): boolean {
  const held = getHeldItem(world);
  if (!held || world.player.hidingInFixtureUid) return false;
  const p = world.player;

  const dropDist = held.itemId === 'glass_bottle' ? 1.55 : 0.65;
  let tx = p.x + Math.cos(p.angle) * dropDist;
  let tz = p.z + Math.sin(p.angle) * dropDist;
  if (!canCircleStand(world, p.floor, tx, tz, 0.16, false)) {
    tx = p.x;
    tz = p.z;
  }

  p.heldItemUid = null;

  if (held.itemId === 'glass_bottle') {
    world.items = world.items.filter((it) => it.uid !== held.uid);
    world.stats.bottlesThrown += 1;
    p.screenShake = Math.max(p.screenShake, 0.25);
    world.pendingAudio.push({ type: 'bottle_shatter', volume: 0.9 });
    emitNoise(world, p.floor, tx, tz, 14.5, 'bottle_shatter');
    setStatus(world, 'Glass shattered! She heard that...', 2.8);
    return true;
  }

  held.floor = p.floor;
  held.x = tx;
  held.z = tz;
  held.hiddenIn = undefined;
  held.hiddenSection = undefined;
  held.yOffset = undefined;
  held.roomId = getRoomAt(p.floor, tx, tz, world.rooms);

  world.pendingAudio.push({ type: 'drop', volume: 0.65 });
  emitNoise(world, p.floor, tx, tz, 7.5, 'item_drop');
  setStatus(world, `Dropped ${ITEM_CATALOG[held.itemId].name}.`, 1.8);
  return true;
}

export function useHeldUtilityItem(world: WorldState): boolean {
  const held = getHeldItem(world);
  if (!held) return false;

  if (held.itemId === 'battery') {
    world.player.battery = 100;
    world.player.flashlightOn = true;
    world.items = world.items.filter((it) => it.uid !== held.uid);
    world.player.heldItemUid = null;
    world.pendingAudio.push({ type: 'battery_use', volume: 0.8 });
    setStatus(world, 'Flashlight recharged to 100%.', 2.4);
    return true;
  }

  if (held.itemId === 'ward_flare') {
    world.items = world.items.filter((it) => it.uid !== held.uid);
    world.player.heldItemUid = null;
    world.stats.flaresUsed += 1;
    world.player.flareFlash = 1.0;
    world.player.screenShake = Math.max(world.player.screenShake, 0.45);
    world.pendingAudio.push({ type: 'entity_stun', volume: 0.95 });

    const e = world.entity;
    const dist = Math.hypot(e.x - world.player.x, e.z - world.player.z);
    if (world.settings.entityEnabled && e.floor === world.player.floor && dist <= 7.8) {
      e.mode = 'stunned';
      e.stunTimer = world.settings.preset === 'nightmare' ? 4.5 : world.settings.preset === 'hard' ? 6.0 : 8.5;
      e.telegraphTimer = 0;
      e.alertness = 0;
      setStatus(world, 'Salt flare blinded her! Run now!', 3.2);
    } else {
      setStatus(world, 'Salt flare burned out — nothing close.', 2.6);
    }
    return true;
  }

  if (held.itemId === 'gun') {
    const p = world.player;
    if (p.gunFireCooldown > 0) return false;
    if (p.gunAmmo <= 0) {
      p.gunFireCooldown = 0.32;
      world.pendingAudio.push({ type: 'gun_empty', volume: 0.72 });
      setStatus(world, 'Out of ammo — search drawers for bullets.', 2.2);
      return true;
    }

    p.gunAmmo -= 1;
    p.gunFireCooldown = 0.55;
    p.gunRecoil = 1.0;
    p.screenShake = Math.max(p.screenShake, 0.62);
    world.pendingAudio.push({ type: 'gun_shot', volume: 1.0 });
    emitNoise(world, p.floor, p.x, p.z, 22.0, 'gun_shot');

    const e = world.entity;
    const dx = e.x - p.x;
    const dz = e.z - p.z;
    const dist = Math.hypot(dx, dz);
    const dy = Math.abs(e.y - p.y);
    const lookX = Math.cos(p.angle);
    const lookZ = Math.sin(p.angle);
    const dot = dist > 0.01 ? (dx * lookX + dz * lookZ) / dist : 1;

    if (
      world.settings.entityEnabled &&
      e.mode !== 'disabled' &&
      e.mode !== 'stunned' &&
      dy <= 3.5 &&
      dist <= 16.0 &&
      dot >= 0.94 &&
      hasLineOfSight(world.floors, world.doors, p.floor, p.x, p.z, e.floor, e.x, e.z, 16.0)
    ) {
      e.mode = 'stunned';
      const preset = world.settings.preset;
      const killSecs =
        preset === 'easy' || preset === 'ghost' || preset === 'custom'
          ? 180
          : preset === 'normal'
          ? 150
          : 120;
      e.stunTimer = killSecs;
      e.telegraphTimer = 0;
      e.alertness = 0;
      e.seesPlayer = false;
      e.sawPlayerHideIn = null;
      const mins = Math.floor(killSecs / 60);
      const rem = killSecs % 60;
      const durLabel = rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
      world.pendingAudio.push({ type: 'entity_stun', volume: 0.85 });
      setStatus(world, `Direct hit! She is gone for ${durLabel}.`, 3.4);
    } else {
      setStatus(world, 'Missed!', 1.6);
    }
    return true;
  }

  return false;
}

export function tryInteract(world: WorldState): boolean {
  const prompt = findNearestInteractable(world);
  if (!prompt) return false;
  const p = world.player;
  const held = getHeldItem(world);

  if (prompt.kind === 'trap') {
    const trap = world.bearTraps.find((t) => t.uid === prompt.targetId);
    if (!trap) return false;
    if (p.trappedTimer > 0) {
      p.trappedTimer = Math.max(0, p.trappedTimer - 1.1);
      p.screenShake = Math.max(p.screenShake, 0.25);
      world.pendingAudio.push({ type: 'bear_trap_open', volume: 0.72 });
      if (p.trappedTimer <= 0) {
        p.trappedInUid = null;
        trap.cooldown = 2.4;
        setStatus(world, 'You pried your leg free! Run!', 2.2);
      }
      return true;
    }
    trap.armed = true;
    trap.cooldown = 0.6;
    world.pendingAudio.push({ type: 'bear_trap_open', volume: 0.78 });
    setStatus(world, 'Bear trap armed. Lure her onto it!', 2.4);
    return true;
  }

  if (prompt.kind === 'unhide') {
    const f = world.fixtures.find((fix) => fix.uid === p.hidingInFixtureUid);
    p.hidingInFixtureUid = null;
    if (f) {
      const cand = [
        [f.x + 0.72, f.z],
        [f.x - 0.72, f.z],
        [f.x, f.z + 0.72],
        [f.x, f.z - 0.72],
      ];
      for (const [cx, cz] of cand) {
        if (canCircleStand(world, f.floor, cx, cz, PLAYER_RADIUS, false)) {
          p.x = cx;
          p.z = cz;
          break;
        }
      }
    }
    world.pendingAudio.push({ type: 'hide_exit', volume: 0.6 });
    return true;
  }

  if (prompt.kind === 'hide') {
    const f = world.fixtures.find((fix) => fix.uid === prompt.targetId);
    if (!f) return false;
    p.hidingInFixtureUid = f.uid;
    p.crouching = true;
    p.pitch = 0;

    if (f.type === 'wardrobe') {
      p.angle = Math.PI / 2 - f.rotationY;
    } else {
      let bestAngle = p.angle;
      let bestClear = -1;
      for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        let clear = 0;
        for (const step of [0.55, 0.85, 1.15, 1.45, 1.8, 2.15]) {
          if (canCircleStand(world, f.floor, f.x + ca * step, f.z + sa * step, PLAYER_RADIUS, false, true)) {
            clear += 1;
          } else {
            break;
          }
        }
        if (clear > bestClear) {
          bestClear = clear;
          bestAngle = ang;
        }
      }
      p.angle = bestAngle;
    }
    while (p.angle < -Math.PI) p.angle += Math.PI * 2;
    while (p.angle > Math.PI) p.angle -= Math.PI * 2;

    world.stats.timesHidden += 1;
    if (
      world.settings.entityEnabled &&
      (world.entity.mode === 'chase' || world.entity.mode === 'telegraph') &&
      hasLineOfSight(world.floors, world.doors, world.entity.floor, world.entity.x, world.entity.z, p.floor, p.x, p.z, world.settings.visionRange)
    ) {
      world.entity.sawPlayerHideIn = f.uid;
    } else {
      world.entity.sawPlayerHideIn = null;
    }
    world.pendingAudio.push({ type: 'hide_enter', volume: 0.65 });
    setStatus(world, f.type === 'bed' ? 'Hidden under the bed. Stay silent.' : 'Hidden inside. Stay silent.', 2.6);
    return true;
  }

  if (prompt.kind === 'wall_code') {
    p.hasSeenCode = true;
    world.pendingAudio.push({ type: 'pickup', volume: 0.55 });
    setStatus(world, `Wall Code: ${world.exitDoorCode} — memorized.`, 3.8);
    return true;
  }

  if (prompt.kind === 'candle') {
    const candle = world.candles.find((c) => c.uid === prompt.targetId);
    if (!candle || candle.lit) return false;
    if (held?.itemId !== 'lighter') {
      world.pendingAudio.push({ type: 'locked_rattle', volume: 0.4 });
      setStatus(world, 'Find the Vintage Lighter to light this candle.', 2.4);
      return false;
    }
    candle.lit = true;
    world.pendingAudio.push({ type: 'battery_use', volume: 0.72 });
    setStatus(world, 'Candle lit — warm light fills the room.', 2.4);
    return true;
  }

  if (prompt.kind === 'pickup') {
    const item = world.items.find((it) => it.uid === prompt.targetId);
    if (!item) return false;

    if (item.itemId === 'ammo') {
      if (held?.itemId !== 'gun') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.45 });
        setStatus(world, 'Hold the gun in hand to load ammo.', 2.4);
        return false;
      }
      if (p.gunAmmo >= 6) {
        setStatus(world, 'Revolver cylinder is already full (6/6).', 2.0);
        return false;
      }
      const added = Math.min(2, 6 - p.gunAmmo);
      p.gunAmmo += added;
      world.items = world.items.filter((it) => it.uid !== item.uid);
      world.stats.itemsFound += 1;
      world.pendingAudio.push({ type: 'gun_reload', volume: 0.85 });
      setStatus(world, `Loaded +${added} rounds (${p.gunAmmo}/6).`, 2.4);
      return true;
    }

    if (item.itemId === 'keypad_code') p.hasSeenCode = true;

    if (held) {
      held.floor = item.floor;
      held.x = item.x;
      held.z = item.z;
      held.hiddenSection = item.hiddenSection;
      held.yOffset = item.yOffset;
      held.roomId = item.roomId;
      emitNoise(world, item.floor, item.x, item.z, 4.5, 'swap_drop');
    }

    item.yOffset = undefined;
    p.heldItemUid = item.uid;
    world.stats.itemsFound += 1;
    world.pendingAudio.push({ type: 'pickup', volume: 0.7 });
    const meta = ITEM_CATALOG[item.itemId];
    setStatus(
      world,
      item.itemId === 'keypad_code'
        ? `Door Code: ${world.exitDoorCode} — memorized.`
        : `Picked up ${meta.name}.`,
      2.6
    );
    return true;
  }

  if (prompt.kind === 'door') {
    const door = world.doors[prompt.targetId];
    if (!door) return false;
    door.open = !door.open;
    if (door.isSecretBookcase) {
      world.pendingAudio.push({ type: 'bookcase_slide', volume: 0.85 });
      emitNoise(world, door.floor, door.x + 0.5, door.z + 0.5, 9.0, 'secret_bookcase');
      setStatus(world, door.open ? 'The bookcase slid aside!' : 'Bookcase concealed again.', 2.6);
    } else {
      world.pendingAudio.push({ type: door.open ? 'door_open' : 'door_close', volume: 0.72 });
      emitNoise(world, door.floor, door.x + 0.5, door.z + 0.5, door.open ? 6.4 : 5.2, 'door');
    }
    return true;
  }

  if (prompt.kind === 'fixture') {
    const [uidPart, secPart] = prompt.targetId.split(':');
    const f = world.fixtures.find((fix) => fix.uid === uidPart);
    if (!f) return false;

    if (f.type === 'safe') {
      if (held?.itemId !== 'safe_key') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.6 });
        setStatus(world, 'Locked tight. Needs Iron Safe Key.', 2.4);
        return false;
      }
      f.opened = true;
      world.items.forEach((it) => {
        if (it.hiddenIn === f.uid) {
          it.hiddenIn = undefined;
          it.floor = f.floor;
          it.x = f.x - 0.65;
          it.z = f.z;
        }
      });
      world.pendingAudio.push({ type: 'lock_open', volume: 0.85 });
      setStatus(world, `Safe open! Door Code note inside (${world.exitDoorCode}).`, 3.4);
      return true;
    }

    if (f.type === 'fuse_box') {
      if (held?.itemId !== 'wire_cutters') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.55 });
        setStatus(world, 'Live alarm wires. Needs Wire Cutters.', 2.4);
        return false;
      }
      f.opened = true;
      world.locks.alarmDisabled = true;
      world.stats.locksOpened = countUnlockedLocks(world.locks);
      world.pendingAudio.push({ type: 'wire_snip', volume: 0.85 });
      emitNoise(world, f.floor, f.x, f.z, 7.5, 'wire_snip');
      setStatus(world, 'Alarm wire cut! Front door buzzer disabled.', 3.2);
      return true;
    }

    if (f.type === 'crate') {
      if (held?.itemId !== 'hammer') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.55 });
        setStatus(world, 'Nailed shut. Needs Claw Hammer.', 2.4);
        return false;
      }
      f.opened = true;
      world.items.forEach((it) => {
        if (it.hiddenIn === f.uid) {
          it.hiddenIn = undefined;
          it.floor = f.floor;
          it.x = f.x - 0.65;
          it.z = f.z;
        }
      });
      p.screenShake = Math.max(p.screenShake, 0.3);
      world.pendingAudio.push({ type: 'hammer_plank', volume: 0.9 });
      emitNoise(world, f.floor, f.x, f.z, 12.0, 'crate_break');
      setStatus(world, 'Crate pried open! Iron Crowbar revealed.', 3.2);
      return true;
    }

    if (f.type === 'chest') {
      if (f.uid === 'chest_gun') {
        f.opened = true;
        world.items.forEach((it) => {
          if (it.hiddenIn === f.uid) {
            it.hiddenIn = undefined;
            it.floor = f.floor;
            it.x = f.x + Math.sin(f.rotationY) * 0.44;
            it.z = f.z + Math.cos(f.rotationY) * 0.44;
            it.yOffset = 0.0;
          }
        });
        world.pendingAudio.push({ type: 'lock_open', volume: 0.85 });
        setStatus(world, 'Gun box opened! Service Revolver revealed.', 3.2);
        return true;
      }
      if (held?.itemId !== 'crowbar') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.55 });
        setStatus(world, 'Rusted shut. Needs Iron Crowbar.', 2.4);
        return false;
      }
      f.opened = true;
      world.items.forEach((it) => {
        if (it.hiddenIn === f.uid) {
          it.hiddenIn = undefined;
          it.floor = f.floor;
          it.x = f.x - 0.65;
          it.z = f.z;
        }
      });
      p.screenShake = Math.max(p.screenShake, 0.32);
      world.pendingAudio.push({ type: 'crowbar_pry', volume: 0.9 });
      emitNoise(world, f.floor, f.x, f.z, 11.5, 'chest_pry');
      setStatus(world, 'Chest forced open! Silver Master Key inside.', 3.2);
      return true;
    }

    if (f.type === 'drawer_cabinet') {
      const secParsed = secPart !== undefined ? Number(secPart) : getAimedDrawerSection(p);
      const secIdx = (secParsed === 0 || secParsed === 1 || secParsed === 2 ? secParsed : 0) as 0 | 1 | 2;
      return toggleDrawerSection(world, f.uid, secIdx);
    }

    if (f.type === 'dig_spot') {
      if (held?.itemId !== 'shovel') {
        world.pendingAudio.push({ type: 'locked_rattle', volume: 0.55 });
        setStatus(world, 'Soft earth marked with X stakes. Needs Iron Shovel.', 2.6);
        return false;
      }
      f.opened = true;
      world.items.forEach((it) => {
        if (it.hiddenIn === f.uid) {
          it.hiddenIn = undefined;
          it.floor = f.floor;
          it.x = f.x;
          it.z = f.z;
          it.roomId = f.roomId;
        }
      });
      p.screenShake = Math.max(p.screenShake, 0.28);
      world.pendingAudio.push({ type: 'dig_dirt', volume: 0.9 });
      emitNoise(world, f.floor, f.x, f.z, 9.5, 'dig_dirt');
      setStatus(world, 'Dug up the dirt mound! Brass Padlock Key unearthed.', 3.4);
      return true;
    }
  }

  if (prompt.kind === 'exit') {
    const locks = world.locks;
    if (isExitFullyUnlocked(locks)) {
      if (world.animateCutscenes) {
        startEscapeCutscene(world);
      } else {
        world.phase = 'victory';
        world.pendingAudio.push({ type: 'escape_win', volume: 0.95 });
        setStatus(world, 'You escaped Mournhouse.', 5.0);
      }
      return true;
    }
    if (!locks.planksRemoved && held?.itemId === 'hammer') {
      locks.planksRemoved = true;
      world.stats.locksOpened = countUnlockedLocks(world.locks);
      p.screenShake = Math.max(p.screenShake, 0.38);
      world.pendingAudio.push({ type: 'hammer_plank', volume: 0.95 });
      const exitFix = world.fixtures.find((fix) => fix.type === 'exit_door');
      emitNoise(world, GROUND_FLOOR, exitFix?.x ?? EXIT_CENTER_X, exitFix?.z ?? EXIT_DOOR_Z - 0.45, 13.5, 'door_plank');
      setStatus(world, 'Wooden planks ripped off! (Loud noise!)', 3.0);
      return true;
    }
    if (!locks.padlockOpened && held?.itemId === 'padlock_key') {
      locks.padlockOpened = true;
      world.stats.locksOpened = countUnlockedLocks(world.locks);
      world.pendingAudio.push({ type: 'lock_open', volume: 0.85 });
      setStatus(world, 'Brass padlock unlocked!', 2.6);
      return true;
    }
    if (!locks.keypadUnlocked && (held?.itemId === 'keypad_code' || p.hasSeenCode)) {
      locks.keypadUnlocked = true;
      world.stats.locksOpened = countUnlockedLocks(world.locks);
      world.pendingAudio.push({ type: 'keypad_beep', volume: 0.85 });
      setStatus(world, `Keypad unlocked with ${world.exitDoorCode}!`, 2.6);
      return true;
    }
    if (!locks.deadboltUnlocked && held?.itemId === 'master_key') {
      locks.deadboltUnlocked = true;
      world.stats.locksOpened = countUnlockedLocks(world.locks);
      world.pendingAudio.push({ type: 'lock_open', volume: 0.9 });
      setStatus(world, 'Final deadbolt turned!', 2.6);
      return true;
    }
    world.pendingAudio.push({ type: 'locked_rattle', volume: 0.72 });
    const exitFixRattle = world.fixtures.find((fix) => fix.type === 'exit_door');
    emitNoise(world, GROUND_FLOOR, exitFixRattle?.x ?? EXIT_CENTER_X, exitFixRattle?.z ?? EXIT_DOOR_Z - 0.45, 6.0, 'door_rattle');
    if (!locks.planksRemoved) {
      setStatus(world, 'Barred shut. You need the Claw Hammer.', 2.8);
    } else if (!locks.alarmDisabled) {
      setStatus(world, 'Door alarm is armed. Cut the wire first.', 2.8);
    } else if (!locks.padlockOpened) {
      setStatus(world, 'Needs the Brass Padlock Key.', 2.8);
    } else if (!locks.keypadUnlocked) {
      setStatus(world, 'Keypad locked. Find the Door Code.', 2.8);
    } else {
      setStatus(world, 'Needs the Silver Master Key.', 2.8);
    }
    return false;
  }

  return false;
}

export function triggerPlayerCaught(world: WorldState, reason = 'The Governess caught you.'): void {
  if (world.phase !== 'playing') return;
  world.stats.timesCaught += 1;
  world.caughtReason = reason;
  world.caughtTimer = 2.6;
  world.player.hurtFlash = 1.0;
  world.player.screenShake = 1.0;
  world.pendingAudio.push({ type: 'entity_caught', volume: 1.0 });

  if (world.animateCutscenes) {
    const isFinal = world.stats.day >= world.settings.maxDays;
    world.pendingAudio.push({ type: 'hit_slam', volume: 1.0 });
    world.pendingAudio.push({ type: 'granny_laugh', volume: 0.72 });
    world.cutscene = {
      kind: isFinal ? 'die' : 'caught',
      timer: 0,
      duration: isFinal ? 3.2 : 2.35,
      eyelidClose: 0,
      hitFlash: 0.95,
      originX: world.player.x,
      originZ: world.player.z,
      originY: world.player.y,
      originAngle: world.player.angle,
      grannyStartDist: 1.25,
    };
    world.statusMessage = '';
    world.statusTimer = 0;
    return;
  }

  if (world.stats.day >= world.settings.maxDays) {
    world.phase = 'gameover';
  } else {
    world.phase = 'caught';
  }
}

export function resumeNextDay(world: WorldState): void {
  if (world.phase !== 'caught') return;
  world.stats.day += 1;
  world.player.floor = PLAYER_SPAWN.floor;
  world.player.x = PLAYER_SPAWN.x;
  world.player.z = PLAYER_SPAWN.z;
  world.player.y = getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.floor);
  world.player.angle = PLAYER_SPAWN.angle;
  world.player.pitch = 0;
  world.player.hidingInFixtureUid = null;
  world.player.trappedTimer = 0;
  world.player.trappedInUid = null;
  world.player.gunFireCooldown = 0;
  world.player.gunRecoil = 0;
  world.player.crouching = false;
  world.player.stamina = 100;
  world.player.hurtFlash = 0.45;
  world.player.currentRoom = 'master';

  world.entity.floor = ENTITY_SPAWN.floor;
  world.entity.x = ENTITY_SPAWN.x;
  world.entity.z = ENTITY_SPAWN.z;
  world.entity.y = getFloorHeightAt(ENTITY_SPAWN.x, ENTITY_SPAWN.z, ENTITY_SPAWN.floor);
  world.entity.mode = world.settings.entityEnabled ? 'patrol' : 'disabled';
  world.entity.path = [];
  world.entity.waypointIndex = 0;
  world.entity.sawPlayerHideIn = null;
  world.entity.telegraphTimer = 0;
  world.entity.stunTimer = 0;
  world.entity.alertness = 0;
  world.entity.seesPlayer = false;

  world.phase = 'playing';
  if (world.animateCutscenes) {
    startWakeCutscene(world);
    world.statusMessage = '';
    world.statusTimer = 0;
  } else {
    setStatus(
      world,
      world.stats.day >= world.settings.maxDays
        ? 'Final Day. Do not let her find you.'
        : `Day ${world.stats.day}. You woke up back in the bedroom.`,
      3.6
    );
  }
}

export function stepCutscene(world: WorldState, dt: number): boolean {
  const cs = world.cutscene;
  if (cs.kind === 'none') return false;
  cs.timer += dt;
  const p = Math.max(0, Math.min(1, cs.timer / Math.max(0.1, cs.duration)));

  if (cs.kind === 'wake') {
    // Quick blink open so player clearly sees lying on the bed and standing up
    if (p < 0.14) {
      cs.eyelidClose = 1 - (p / 0.14) * 0.72;
    } else if (p < 0.22) {
      cs.eyelidClose = 0.28 + ((p - 0.14) / 0.08) * 0.36;
    } else if (p < 0.38) {
      cs.eyelidClose = Math.max(0, 0.64 * (1 - (p - 0.22) / 0.16));
    } else {
      cs.eyelidClose = 0;
    }
    cs.hitFlash = 0;
    if (p >= 1) {
      cs.kind = 'none';
      cs.eyelidClose = 0;
      world.player.floor = PLAYER_SPAWN.floor;
      world.player.x = PLAYER_SPAWN.x;
      world.player.z = PLAYER_SPAWN.z;
      world.player.y = getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.floor);
      world.player.angle = PLAYER_SPAWN.angle;
      world.player.pitch = 0;
      if (world.stats.day >= world.settings.maxDays && world.settings.maxDays < 99) {
        setStatus(world, 'Final Day. Do not let her find you.', 3.2);
      } else {
        setStatus(world, `Day ${world.stats.day}. Escape the house.`, 2.6);
      }
    }
    return true;
  }

  if (cs.kind === 'caught') {
    // Hit flash on rolling pin swing, then slam black eyelids and auto-wake on next day!
    cs.hitFlash = p < 0.22 ? 0.92 * (1 - p / 0.22) : p > 0.26 && p < 0.48 ? 0.55 : Math.max(0, 0.55 * (1 - (p - 0.48) / 0.35));
    cs.eyelidClose = p < 0.48 ? 0 : Math.min(1, (p - 0.48) / 0.38);
    if (p >= 1) {
      world.phase = 'caught';
      resumeNextDay(world);
    }
    return true;
  }

  if (cs.kind === 'die') {
    cs.hitFlash = p < 0.26 ? 0.95 : Math.max(0.15, 0.95 * (1 - (p - 0.26) / 0.5));
    cs.eyelidClose = p < 0.52 ? 0 : Math.min(1, (p - 0.52) / 0.42);
    if (p >= 1) {
      cs.kind = 'none';
      cs.eyelidClose = 1;
      cs.hitFlash = 0;
      world.phase = 'gameover';
    }
    return true;
  }

  if (cs.kind === 'escape') {
    // Walk out into moonlit courtyard, glance back briefly, fade gently into victory screen
    cs.hitFlash = 0;
    cs.eyelidClose = p < 0.78 ? 0 : Math.min(1, (p - 0.78) / 0.22);
    if (p >= 1) {
      cs.kind = 'none';
      cs.eyelidClose = 0;
      world.phase = 'victory';
      setStatus(world, 'You escaped Mourn House.', 5.0);
    }
    return true;
  }
  return false;
}

function panFromWorldPos(playerX: number, playerZ: number, playerAngle: number, tx: number, tz: number): number {
  const dx = tx - playerX;
  const dz = tz - playerZ;
  const rightX = -Math.sin(playerAngle);
  const rightZ = Math.cos(playerAngle);
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return 0;
  return Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / len));
}

export function updateEntityAI(world: WorldState, dt: number): void {
  const e = world.entity;
  const p = world.player;

  if (!world.settings.entityEnabled || e.mode === 'disabled') {
    e.mode = 'disabled';
    e.distToPlayer = 99;
    e.alertness = 0;
    e.seesPlayer = false;
    return;
  }

  const sameFloor = e.floor === p.floor;
  const dyPlayer = Math.abs(e.y - p.y);
  const horizDist = Math.hypot(p.x - e.x, p.z - e.z);
  e.distToPlayer = Math.hypot(horizDist, dyPlayer * 1.15);

  if (e.mode === 'stunned') {
    const wasLongKill = e.stunTimer > 15;
    e.stunTimer -= dt;
    e.alertness = 0;
    e.seesPlayer = false;
    e.y = getFloorHeightAt(e.x, e.z, e.floor);
    if (e.stunTimer <= 0) {
      if (wasLongKill) {
        e.floor = ENTITY_SPAWN.floor;
        e.x = ENTITY_SPAWN.x;
        e.z = ENTITY_SPAWN.z;
        e.y = floorToY(ENTITY_SPAWN.floor);
        e.path = [];
      }
      e.mode = 'patrol';
      e.modeTimer = 3.2;
      setStatus(world, 'She is back... listen closely.', 2.8);
    }
    return;
  }

  const hidingSafe = p.hidingInFixtureUid !== null && e.sawPlayerHideIn !== p.hidingInFixtureUid;
  const crouchSightPenalty = p.crouching ? 0.56 : 1.0;
  const flashlightBoost = p.flashlightOn ? 1.12 : 0.66;
  const effectiveSight = world.settings.visionRange * crouchSightPenalty * flashlightBoost;

  const canSeePlayer =
    !hidingSafe &&
    dyPlayer <= 4.1 &&
    horizDist <= effectiveSight &&
    hasLineOfSight(world.floors, world.doors, e.floor, e.x, e.z, p.floor, p.x, p.z, effectiveSight);

  // Granny has tight immediate body-bump awareness, narrower when player crouches silently
  let inCone = dyPlayer <= 3.2 && horizDist <= (p.crouching ? 0.72 : 1.05);
  if (!inCone && canSeePlayer) {
    const toPx = (p.x - e.x) / Math.max(0.01, horizDist);
    const toPz = (p.z - e.z) / Math.max(0.01, horizDist);
    inCone = toPx * e.dirX + toPz * e.dirZ >= 0.14;
  }

  const spotted = canSeePlayer && inCone;
  e.seesPlayer = spotted;

  if (spotted) {
    if (e.mode !== 'chase' && e.mode !== 'telegraph') {
      e.mode = 'telegraph';
      e.telegraphTimer = 0.48;
      e.targetFloor = p.floor;
      e.targetX = p.x;
      e.targetZ = p.z;
      e.alertness = 1.0;
      const pan = panFromWorldPos(p.x, p.z, p.angle, e.x, e.z);
      world.pendingAudio.push({ type: 'entity_alert', pan, volume: 0.94 });
    } else if (e.mode === 'chase') {
      e.targetFloor = p.floor;
      e.targetX = p.x;
      e.targetZ = p.z;
      e.modeTimer = 4.6;
      e.alertness = 1.0;
    }
  }

  if (e.mode === 'telegraph') {
    e.telegraphTimer -= dt;
    e.y = getFloorHeightAt(e.x, e.z, e.floor);
    if (horizDist > 0.05) {
      e.dirX = (p.x - e.x) / horizDist;
      e.dirZ = (p.z - e.z) / horizDist;
    }
    if (e.telegraphTimer <= 0) {
      e.mode = 'chase';
      e.modeTimer = 4.6;
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, p.floor, p.x, p.z);
      e.repathTimer = 0.35;
    }
    return;
  }

  if (e.mode === 'chase') {
    e.modeTimer -= dt;
    e.alertness = Math.min(1, e.alertness + dt * 2.2);
    if (hidingSafe && e.modeTimer < 1.2) {
      e.mode = 'search';
      e.modeTimer = 3.2;
      e.path = [];
    } else if (!spotted && e.modeTimer <= 0) {
      e.mode = 'investigate';
      e.modeTimer = 5.0;
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, e.targetFloor, e.targetX, e.targetZ);
    }
  } else if (e.mode === 'investigate') {
    e.modeTimer -= dt;
    e.alertness = Math.max(0.52, e.alertness - dt * 0.04);
    const reached = e.floor === e.targetFloor && Math.hypot(e.targetX - e.x, e.targetZ - e.z) < 0.72;
    if (e.modeTimer <= 0 || reached) {
      e.mode = 'search';
      e.modeTimer = 3.0;
    }
  } else if (e.mode === 'search') {
    e.modeTimer -= dt;
    e.alertness = Math.max(0.25, e.alertness - dt * 0.18);
    const angle = Math.atan2(e.dirZ, e.dirX) + Math.sin(world.totalTicks * 0.09) * dt * 1.55;
    e.dirX = Math.cos(angle);
    e.dirZ = Math.sin(angle);
    if (e.modeTimer <= 0) {
      e.mode = 'patrol';
      e.path = [];
      const pan = panFromWorldPos(p.x, p.z, p.angle, e.x, e.z);
      world.pendingAudio.push({ type: 'granny_laugh', pan, volume: 0.72 });
    }
  } else {
    e.alertness = Math.max(0, e.alertness - dt * 0.35);
    const wp = ENTITY_PATROL_WAYPOINTS[e.waypointIndex];
    if (e.floor === wp.floor && Math.hypot(wp.x - e.x, wp.z - e.z) < 0.85) {
      e.waypointIndex = (e.waypointIndex + 1) % ENTITY_PATROL_WAYPOINTS.length;
      const nextWp = ENTITY_PATROL_WAYPOINTS[e.waypointIndex];
      e.targetFloor = nextWp.floor;
      e.targetX = nextWp.x;
      e.targetZ = nextWp.z;
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, nextWp.floor, nextWp.x, nextWp.z);
    } else if (e.path.length === 0) {
      e.targetFloor = wp.floor;
      e.targetX = wp.x;
      e.targetZ = wp.z;
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, wp.floor, wp.x, wp.z);
    }
  }

  // Random eerie Granny laughs while wandering/searching out of sight to unnerve the player
  if ((e.mode === 'patrol' || e.mode === 'search' || e.mode === 'investigate') && !e.seesPlayer) {
    e.ambientLaughTimer = (e.ambientLaughTimer ?? 14.0) - dt;
    if (e.ambientLaughTimer <= 0) {
      e.ambientLaughTimer = 16.0 + Math.random() * 18.0;
      const pan = panFromWorldPos(p.x, p.z, p.angle, e.x, e.z);
      world.pendingAudio.push({ type: 'granny_laugh', pan, volume: e.distToPlayer < 16 ? 0.68 : 0.44 });
    }
  }

  e.repathTimer -= dt;
  const onStairNow = isStairCoordOnFloor(e.floor, e.x, e.z);
  if ((e.mode === 'chase' || e.mode === 'investigate') && e.repathTimer <= 0) {
    // When chasing on the SAME open staircase, keep moving smoothly toward target without churning BFS
    if (e.mode === 'chase' && spotted && sameFloor && !onStairNow) {
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, e.targetFloor, e.targetX, e.targetZ);
    } else {
      e.path = findPathBFS(world.floors, e.floor, e.x, e.z, e.targetFloor, e.targetX, e.targetZ);
    }
    e.repathTimer = e.mode === 'chase' ? (onStairNow ? 0.55 : 0.32) : 0.85;
  }

  let speed = BASE_ENTITY_SPEED * world.settings.entitySpeed;
  if (e.mode === 'chase') speed *= 1.38;
  else if (e.mode === 'investigate') speed *= 1.28;
  else if (e.mode === 'search') speed *= 0;

  // Retry cross-floor pathing if Granny somehow emptied her path before reaching an investigate target
  if (e.mode === 'investigate' && e.path.length === 0) {
    e.path = findPathBFS(world.floors, e.floor, e.x, e.z, e.targetFloor, e.targetX, e.targetZ);
  }

  if (speed > 0 && e.path.length > 0) {
    let next = e.path[0];
    // Consume already-reached nodes smoothly (skip same-tile cross-floor stair markers since moveWithCollision ramps y continuously!)
    while (
      e.path.length > 1 &&
      Math.hypot(next.x - e.x, next.z - e.z) < 0.38 &&
      (next.floor === e.floor || onStairNow)
    ) {
      e.path.shift();
      next = e.path[0];
    }

    const dx = next.x - e.x;
    const dz = next.z - e.z;
    const dist = Math.hypot(dx, dz);

    // If next node is strictly directly across floors on the SAME stair tile, push toward stair exit direction!
    let moveDirX = dist > 0.04 ? dx / dist : e.dirX;
    let moveDirZ = dist > 0.04 ? dz / dist : e.dirZ;
    if (dist <= 0.04 && next.floor !== e.floor && onStairNow) {
      moveDirX = 0;
      moveDirZ = next.floor > e.floor ? -1 : 1; // North = UP stairs, South = DOWN stairs
    }

    const mx = moveDirX * speed * dt;
    const mz = moveDirZ * speed * dt;
    e.dirX = moveDirX;
    e.dirZ = moveDirZ;

    // Auto-open any closed door around Granny so she never snags on doorframes
    const perpX = -moveDirZ;
    const perpZ = moveDirX;
    const doorProbes = [
      [e.x + moveDirX * 0.72, e.z + moveDirZ * 0.72],
      [e.x + moveDirX * 0.52 + perpX * 0.35, e.z + moveDirZ * 0.52 + perpZ * 0.35],
      [e.x + moveDirX * 0.52 - perpX * 0.35, e.z + moveDirZ * 0.52 - perpZ * 0.35],
      [e.x, e.z],
      [next.x, next.z],
    ];
    for (const [px, pz] of doorProbes) {
      const aheadKey = `${e.floor}:${Math.floor(px)},${Math.floor(pz)}`;
      const aheadDoor = world.doors[aheadKey];
      if (aheadDoor && !aheadDoor.open) {
        aheadDoor.open = true;
        world.pendingAudio.push({
          type: 'door_open',
          pan: panFromWorldPos(p.x, p.z, p.angle, aheadDoor.x + 0.5, aheadDoor.z + 0.5),
          volume: Math.max(0.2, Math.min(0.85, 1 - e.distToPlayer / 18)),
        });
      }
    }

    // Use the target floor context only while crossing a physical stair exit edge
    const stepFloor: FloorIndex =
      onStairNow && next.floor !== e.floor ? next.floor : e.floor;
    let moved = moveWithCollision(world, e.floor, e.x, e.z, mx, mz, ENTITY_RADIUS, true);
    if (Math.hypot(moved.x - e.x, moved.z - e.z) <= 0.004 && stepFloor !== e.floor) {
      moved = moveWithCollision(world, stepFloor, e.x, e.z, mx, mz, ENTITY_RADIUS, true);
    }

    const emitEntityFootstep = () => {
      e.footstepTimer -= dt;
      if (e.footstepTimer <= 0) {
        e.stepCount += 1;
        e.footstepTimer = e.mode === 'chase' ? 0.3 : 0.52;
        if (e.distToPlayer < 18) {
          const vol = Math.max(0.14, Math.min(0.98, 1 - e.distToPlayer / 18));
          const pan = panFromWorldPos(p.x, p.z, p.angle, e.x, e.z);
          world.pendingAudio.push({ type: 'footstep_entity', pan, volume: vol });
        }
      }
    };

    if (Math.hypot(moved.x - e.x, moved.z - e.z) > 0.003) {
      e.x = moved.x;
      e.z = moved.z;
      e.floor = moved.floor;
      e.y = moved.y;
      emitEntityFootstep();
    } else {
      // Corner nudge slide if Granny snags on a doorframe/stair edge
      const slideX = moveWithCollision(world, e.floor, e.x, e.z, mx, 0, ENTITY_RADIUS * 0.78, true);
      const slideZ = moveWithCollision(world, e.floor, e.x, e.z, 0, mz, ENTITY_RADIUS * 0.78, true);
      if (Math.hypot(slideX.x - e.x, slideX.z - e.z) > 0.003) {
        e.x = slideX.x;
        e.z = slideX.z;
        e.floor = slideX.floor;
        e.y = slideX.y;
        emitEntityFootstep();
      } else if (Math.hypot(slideZ.x - e.x, slideZ.z - e.z) > 0.003) {
        e.x = slideZ.x;
        e.z = slideZ.z;
        e.floor = slideZ.floor;
        e.y = slideZ.y;
        emitEntityFootstep();
      } else if (isWalkableForEntity(world.floors, next.floor, Math.floor(next.x), Math.floor(next.z))) {
        e.path = findPathBFS(world.floors, e.floor, e.x, e.z, e.targetFloor, e.targetX, e.targetZ);
      }
    }
  }
  e.y = getFloorHeightAt(e.x, e.z, e.floor);

  // Armed bear traps can snap shut on Granny and stun her!
  for (const trap of world.bearTraps) {
    if (trap.armed && trap.cooldown <= 0 && trap.floor === e.floor && Math.hypot(e.x - trap.x, e.z - trap.z) < 0.44) {
      trap.armed = false;
      trap.cooldown = 1.5;
      e.mode = 'stunned';
      e.stunTimer = 5.0;
      e.alertness = 0;
      const pan = panFromWorldPos(p.x, p.z, p.angle, trap.x, trap.z);
      world.pendingAudio.push({ type: 'bear_trap_snap', pan, volume: 0.92 });
      setStatus(world, 'She stepped in a bear trap! She is stunned!', 3.2);
      break;
    }
  }

  if (
    !hidingSafe &&
    Math.abs(e.y - p.y) < 2.1 &&
    horizDist <= CATCH_DISTANCE &&
    hasLineOfSight(world.floors, world.doors, e.floor, e.x, e.z, p.floor, p.x, p.z, CATCH_DISTANCE + 0.35)
  ) {
    triggerPlayerCaught(world, 'She caught you in the ' + getRoomName(p.currentRoom, world.rooms) + '.');
  }
}

export function stepSimulation(world: WorldState, input: InputState, rawDt: number): void {
  const dt = Math.min(0.05, Math.max(0, rawDt));
  if (world.phase !== 'playing') return;

  world.totalTicks += 1;

  // Drive live 3D wake/caught/death animations smoothly before allowing player control
  if (world.cutscene.kind !== 'none') {
    for (const key in world.doors) {
      const d = world.doors[key];
      const target = d.open ? 1 : 0;
      d.openAmount += (target - d.openAmount) * Math.min(1, dt * 8.0);
    }
    stepCutscene(world, dt);
    return;
  }

  world.stats.elapsedSeconds += dt;

  const p = world.player;

  if (world.statusTimer > 0) {
    world.statusTimer = Math.max(0, world.statusTimer - dt);
    if (world.statusTimer === 0) world.statusMessage = '';
  }
  p.screenShake = Math.max(0, p.screenShake - dt * 1.9);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 1.6);
  p.flareFlash = Math.max(0, p.flareFlash - dt * 2.2);
  p.noiseLevel = Math.max(0, p.noiseLevel - dt * 1.25);
  p.gunFireCooldown = Math.max(0, p.gunFireCooldown - dt);
  p.gunRecoil = Math.max(0, p.gunRecoil - dt * 4.5);

  if (world.lastNoise) {
    world.lastNoise.age += dt;
    if (world.lastNoise.age > 2.5) world.lastNoise = null;
  }

  for (const key in world.doors) {
    const d = world.doors[key];
    const target = d.open ? 1 : 0;
    d.openAmount += (target - d.openAmount) * Math.min(1, dt * 11.5);
  }

  if (input.crouchToggle && !p.hidingInFixtureUid) {
    const nextCrouch = !p.crouching;
    const onLowTile = world.floors[p.floor][Math.floor(p.z)]?.[Math.floor(p.x)] === 13;
    if (!nextCrouch && onLowTile) {
      setStatus(world, 'Low ceiling — stay crouched until clear.', 1.8);
    } else {
      p.crouching = nextCrouch;
      world.pendingAudio.push({ type: 'crouch_rustle', volume: 0.42 });
    }
  }

  if (input.flashlightPressed) {
    world.pendingAudio.push({ type: 'flashlight_click', volume: 0.35 });
    p.flashlightOn = true;
    p.battery = 100;
  }

  if (input.flarePressed) useHeldUtilityItem(world);
  if (input.dropPressed) dropOrThrowItem(world);
  if (input.interactPressed) {
    tryInteract(world);
    if (world.phase !== 'playing') return;
  }

  // Smooth yaw & vertical pitch look (full peek scanning when hiding!)
  const keyTurnSpeed = 2.25 * world.settings.lookSensitivity;
  p.angle += input.turn * keyTurnSpeed * dt + input.turnDelta;
  while (p.angle < -Math.PI) p.angle += Math.PI * 2;
  while (p.angle > Math.PI) p.angle -= Math.PI * 2;
  if (p.hidingInFixtureUid) {
    const hf = world.fixtures.find((fix) => fix.uid === p.hidingInFixtureUid);
    if (hf && hf.type === 'wardrobe') {
      const base = Math.PI / 2 - hf.rotationY;
      let diff = p.angle - base;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      diff = Math.max(-1.12, Math.min(1.12, diff));
      p.angle = base + diff;
    }
  }
  p.pitch = Math.max(-0.95, Math.min(0.85, p.pitch + input.pitchDelta));

  for (const trap of world.bearTraps) {
    if (trap.cooldown > 0) trap.cooldown = Math.max(0, trap.cooldown - dt);
  }

  // Permanent infinite left-hand flashlight beam (never drains or dies)
  p.battery = 100;
  p.flashlightOn = true;

  if (p.trappedTimer > 0) {
    p.trappedTimer = Math.max(0, p.trappedTimer - dt);
    if (p.trappedTimer <= 0) {
      const t = world.bearTraps.find((bt) => bt.uid === p.trappedInUid);
      if (t) t.cooldown = 2.4;
      p.trappedInUid = null;
      setStatus(world, 'Broke free from the bear trap!', 2.0);
    }
    p.stamina = Math.min(100, p.stamina + dt * 6);
  } else if (!p.hidingInFixtureUid) {
    resolveStuckPlayer(world);
    const fwd = Math.max(-1, Math.min(1, input.forward));
    const str = Math.max(-1, Math.min(1, input.strafe));
    const mag = Math.hypot(fwd, str);
    const nf = mag > 1 ? fwd / mag : fwd;
    const ns = mag > 1 ? str / mag : str;

    const wantsSprint = input.sprint && !p.crouching && mag > 0.2 && p.stamina > 8;
    const speed = p.crouching
      ? BASE_CROUCH_SPEED
      : wantsSprint
      ? BASE_SPRINT_SPEED
      : BASE_PLAYER_SPEED;

    if (wantsSprint) p.stamina = Math.max(0, p.stamina - dt * 26);
    else p.stamina = Math.min(100, p.stamina + dt * (mag < 0.1 ? 22 : 11));

    const cosA = Math.cos(p.angle);
    const sinA = Math.sin(p.angle);
    const moveX = (cosA * nf - sinA * ns) * speed * dt;
    const moveZ = (sinA * nf + cosA * ns) * speed * dt;

    const prevX = p.x;
    const prevZ = p.z;
    const moved = moveWithCollision(world, p.floor, p.x, p.z, moveX, moveZ, PLAYER_RADIUS, false, p.crouching);
    p.x = moved.x;
    p.z = moved.z;
    p.floor = moved.floor;
    p.y = moved.y;
    resolveStuckPlayer(world);

    // Gentle hint when standing player bumps into a crouch-only crawlspace beam
    if (!p.crouching && Math.hypot(moveX, moveZ) > 0.002 && Math.hypot(p.x - prevX, p.z - prevZ) < 0.002) {
      const checkTile = world.floors[p.floor][Math.floor(p.z + Math.sign(moveZ) * 0.38)]?.[Math.floor(p.x + Math.sign(moveX) * 0.38)];
      if (checkTile === 13) {
        setStatus(world, 'Low crawlway — tap Crouch to slip through.', 1.8);
      }
    }

    const stepDist = Math.hypot(p.x - prevX, p.z - prevZ);
    if (stepDist > 0.001) {
      p.bobPhase += stepDist * (wantsSprint ? 6.4 : 5.2);
      p.stepDistance += stepDist;
      const stride = p.crouching ? 0.92 : wantsSprint ? 0.72 : 0.85;
      if (p.stepDistance >= stride) {
        p.stepDistance = 0;
        const tileKey = `${p.floor}:${Math.floor(p.x)},${Math.floor(p.z)}`;
        const isCreak = world.settings.creakingFloors && world.creakTiles.has(tileKey) && !p.crouching;
        if (isCreak) {
          world.pendingAudio.push({ type: 'footstep_creak', volume: 0.85 });
          emitNoise(world, p.floor, p.x, p.z, 11.0, 'creak');
          setStatus(world, 'Floorboard creaked! Crouch to stay quiet.', 2.0);
        } else if (wantsSprint) {
          world.pendingAudio.push({ type: 'footstep_player', volume: 0.75 });
          emitNoise(world, p.floor, p.x, p.z, 8.6, 'sprint');
        } else if (p.crouching) {
          world.pendingAudio.push({ type: 'footstep_player', volume: 0.22 });
          p.noiseLevel = Math.max(p.noiseLevel, 0.1);
        } else {
          world.pendingAudio.push({ type: 'footstep_player', volume: 0.45 });
          emitNoise(world, p.floor, p.x, p.z, 4.0, 'walk');
        }
      }
    }

    // Trigger Pantry Falling Cans Noise Trap!
    for (const trap of world.noiseTraps) {
      if (!trap.triggered && trap.floor === p.floor && Math.hypot(p.x - trap.x, p.z - trap.z) < 1.15) {
        trap.triggered = true;
        p.screenShake = Math.max(p.screenShake, 0.35);
        world.pendingAudio.push({ type: 'cans_clatter', volume: 0.95 });
        emitNoise(world, trap.floor, trap.x, trap.z, trap.radius, 'falling_cans');
        setStatus(world, 'Falling cans clattered loudly! She heard that!', 3.2);
      }
    }

    // Trigger Rusty Bear Traps (pin player + alert Granny house-wide!)
    for (const trap of world.bearTraps) {
      if (trap.armed && trap.cooldown <= 0 && trap.floor === p.floor && Math.hypot(p.x - trap.x, p.z - trap.z) < 0.36) {
        trap.armed = false;
        p.trappedTimer = 3.2;
        p.trappedInUid = trap.uid;
        p.x = trap.x;
        p.z = trap.z;
        p.hurtFlash = 0.85;
        p.screenShake = Math.max(p.screenShake, 0.72);
        world.pendingAudio.push({ type: 'bear_trap_snap', volume: 1.0 });
        emitNoise(world, trap.floor, trap.x, trap.z, 16.0, 'bear_trap_snap');
        setStatus(world, 'SNAP! Caught in a bear trap! Pull free!', 3.2);
        break;
      }
    }

    const roomId = getRoomAt(p.floor, p.x, p.z, world.rooms);
    p.currentRoom = roomId;
    if (!p.discoveredRooms.includes(roomId)) {
      p.discoveredRooms.push(roomId);
    }
  } else {
    p.stamina = Math.min(100, p.stamina + dt * 20);
  }

  updateEntityAI(world, dt);
}

export function buildHudSnapshot(world: WorldState): HudSnapshot {
  const held = getHeldItem(world);
  const hidingFix = world.player.hidingInFixtureUid
    ? world.fixtures.find((f) => f.uid === world.player.hidingInFixtureUid)
    : null;

  return {
    phase: world.phase,
    day: world.stats.day,
    maxDays: world.settings.maxDays,
    floor: world.player.floor,
    roomName: getRoomName(world.player.currentRoom, world.rooms),
    currentRoom: world.player.currentRoom,
    discoveredRooms: [...world.player.discoveredRooms],
    crouching: world.player.crouching,
    flashlightOn: world.player.flashlightOn,
    battery: Math.round(world.player.battery),
    stamina: Math.round(world.player.stamina),
    noiseLevel: world.player.noiseLevel,
    hiding: Boolean(hidingFix),
    hidingLabel: hidingFix?.label ?? '',
    heldItem: held ? ITEM_CATALOG[held.itemId] : null,
    hasSeenCode: world.player.hasSeenCode,
    exitDoorCode: world.exitDoorCode,
    locks: { ...world.locks },
    locksOpenedCount: countUnlockedLocks(world.locks),
    entityMode: world.entity.mode,
    entityDist: world.entity.distToPlayer,
    entityAlertness: world.entity.alertness,
    entitySeesPlayer: world.entity.seesPlayer,
    gunAmmo: world.player.gunAmmo,
    prompt: findNearestInteractable(world),
    statusMessage: world.statusMessage,
    elapsedSeconds: world.stats.elapsedSeconds,
    stats: { ...world.stats },
    caughtReason: world.caughtReason,
    playerX: world.player.x,
    playerZ: world.player.z,
    playerAngle: world.player.angle,
    cutsceneKind: world.cutscene.kind,
    eyelidClose: world.cutscene.eyelidClose,
    hitFlash: world.cutscene.hitFlash,
    trapped: world.player.trappedTimer > 0,
    keypadOpen: world.keypadOpen,
  };
}

export function submitExitKeypadCode(
  world: WorldState,
  enteredCode: string
): { ok: boolean; message: string } {
  const clean = enteredCode.replace(/\D/g, '').slice(0, 4);
  if (world.locks.keypadUnlocked) {
    world.keypadOpen = false;
    return { ok: true, message: 'Keypad is already unlocked.' };
  }
  if (clean.length !== 4) {
    return { ok: false, message: 'Enter 4 digits.' };
  }
  if (clean === world.exitDoorCode) {
    world.locks.keypadUnlocked = true;
    world.stats.locksOpened = countUnlockedLocks(world.locks);
    world.keypadOpen = false;
    world.pendingAudio.push({ type: 'keypad_beep', volume: 0.9 });
    const msg = `Keypad unlocked with ${world.exitDoorCode}!`;
    setStatus(world, msg, 3.0);
    return { ok: true, message: msg };
  }
  world.pendingAudio.push({ type: 'locked_rattle', volume: 0.85 });
  const exitFix = world.fixtures.find((fix) => fix.type === 'exit_door');
  emitNoise(world, GROUND_FLOOR, exitFix?.x ?? EXIT_CENTER_X, exitFix?.z ?? EXIT_DOOR_Z - 0.45, 11.0, 'door_rattle');
  const msg = 'Wrong code! Keypad buzzed loudly...';
  setStatus(world, msg, 2.8);
  return { ok: false, message: msg };
}
