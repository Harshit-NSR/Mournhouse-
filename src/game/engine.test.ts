import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTIC_FLOOR,
  BASEMENT_FLOOR,
  ENTITY_PATROL_WAYPOINTS,
  ENTITY_SPAWN,
  FLOOR_HEIGHT,
  GROUND_FLOOR,
  ITEM_SPAWN_ANCHORS,
  MANSION_DECOR_PROPS,
  MAP_HEIGHT,
  MAP_WIDTH,
  NUM_FLOORS,
  PLAYER_SPAWN,
  STAIR01_X1,
  STAIR12_X1,
  STAIR23_X1,
  STAIR_Z_MAX,
  STAIR_Z_MIN,
  UPPER_FLOOR,
  createInitialFixtures,
  createInitialNoiseTraps,
  createMapFloors,
  floorToY,
  getFloorHeightAt,
  getStairElevation,
} from './map';
import { findPathBFS, hasLineOfSight, isWalkableForEntity } from './pathfinding';
import {
  PLAYER_RADIUS,
  canCircleStand,
  createInitialWorldState,
  dropOrThrowItem,
  emitNoise,
  findNearestInteractable,
  moveWithCollision,
  resumeNextDay,
  stepSimulation,
  tryInteract,
  updateEntityAI,
  useHeldUtilityItem,
} from './rules';
import {
  DEFAULT_SETTINGS,
  DIFFICULTY_PRESETS,
  FloorIndex,
  countUnlockedLocks,
  isExitFullyUnlocked,
} from './types';

test('map integrity: 17x14 grid, spawns, 4-floor patrol waypoints, fixtures, traps, and anchors are valid', () => {
  const floors = createMapFloors();
  assert.equal(floors.length, NUM_FLOORS);
  for (let f = 0; f < NUM_FLOORS; f++) {
    assert.equal(floors[f].length, MAP_HEIGHT, `floor ${f} row count must be ${MAP_HEIGHT}`);
    for (let z = 0; z < MAP_HEIGHT; z++) {
      assert.equal(floors[f][z].length, MAP_WIDTH, `floor ${f} row ${z} width must be ${MAP_WIDTH}`);
    }
  }

  assert.equal(
    isWalkableForEntity(floors, PLAYER_SPAWN.floor, Math.floor(PLAYER_SPAWN.x), Math.floor(PLAYER_SPAWN.z)),
    true,
    'player spawn must be walkable'
  );
  assert.equal(
    isWalkableForEntity(floors, ENTITY_SPAWN.floor, Math.floor(ENTITY_SPAWN.x), Math.floor(ENTITY_SPAWN.z)),
    true,
    'entity spawn must be walkable'
  );

  for (const wp of ENTITY_PATROL_WAYPOINTS) {
    assert.equal(
      isWalkableForEntity(floors, wp.floor, Math.floor(wp.x), Math.floor(wp.z)),
      true,
      `patrol waypoint f${wp.floor} (${wp.x},${wp.z}) must be walkable`
    );
  }

  for (const anchor of ITEM_SPAWN_ANCHORS) {
    assert.equal(
      isWalkableForEntity(floors, anchor.floor, Math.floor(anchor.x), Math.floor(anchor.z)),
      true,
      `item anchor f${anchor.floor} (${anchor.x},${anchor.z}) in ${anchor.roomId} must be walkable`
    );
  }

  for (const fix of createInitialFixtures()) {
    assert.equal(
      isWalkableForEntity(floors, fix.floor, Math.floor(fix.x), Math.floor(fix.z)),
      true,
      `fixture ${fix.uid} f${fix.floor} (${fix.x},${fix.z}) must be walkable`
    );
  }

  for (const trap of createInitialNoiseTraps()) {
    assert.equal(
      isWalkableForEntity(floors, trap.floor, Math.floor(trap.x), Math.floor(trap.z)),
      true,
      `noise trap ${trap.uid} f${trap.floor} (${trap.x},${trap.z}) must be walkable`
    );
  }

  // Ensure solid floor-standing decor props sit within valid walkable tiles and don't block doorways
  for (const prop of MANSION_DECOR_PROPS) {
    if (prop.halfX === undefined || prop.halfZ === undefined) continue;
    const tx = Math.floor(prop.x);
    const tz = Math.floor(prop.z);
    assert.equal(
      floors[prop.floor][tz][tx],
      0,
      `solid decor prop ${prop.kind} at f${prop.floor} (${prop.x},${prop.z}) must sit on walkable floor tile 0`
    );
  }
});

test('all three staircases transition smoothly between Basement (0), Ground (1), Upper (2), and Attic (3)', () => {
  assert.equal(getStairElevation(STAIR_Z_MAX + 0.95, 0), floorToY(BASEMENT_FLOOR));
  assert.equal(getStairElevation(STAIR_Z_MIN + 0.05, 0), floorToY(GROUND_FLOOR));
  assert.equal(getStairElevation(STAIR_Z_MAX + 0.95, 1), floorToY(GROUND_FLOOR));
  assert.equal(getStairElevation(STAIR_Z_MIN + 0.05, 1), floorToY(UPPER_FLOOR));
  assert.equal(getStairElevation(STAIR_Z_MAX + 0.95, 2), floorToY(UPPER_FLOOR));
  assert.equal(getStairElevation(STAIR_Z_MIN + 0.05, 2), floorToY(ATTIC_FLOOR));

  const world = createInitialWorldState(DEFAULT_SETTINGS, 99);

  // Basement -> Ground staircase 0 -> 1
  let cur01 = { floor: 0 as FloorIndex, x: STAIR01_X1 + 0.5, z: STAIR_Z_MAX + 0.8, y: floorToY(0) };
  for (let i = 0; i < 20; i++) {
    cur01 = moveWithCollision(world, cur01.floor, cur01.x, cur01.z, 0, -0.22, 0.25, false);
  }
  assert.equal(cur01.floor, 1, 'walking north up cellar staircase must transition to ground floor 1');
  assert.equal(cur01.y, floorToY(1), 'player y must snap to ground floor height at stair top');

  // Grand staircase 1 -> 2
  let cur12 = { floor: 1 as FloorIndex, x: STAIR12_X1 + 0.8, z: STAIR_Z_MAX + 0.8, y: floorToY(1) };
  for (let i = 0; i < 20; i++) {
    cur12 = moveWithCollision(world, cur12.floor, cur12.x, cur12.z, 0, -0.22, 0.25, false);
  }
  assert.equal(cur12.floor, 2, 'walking north up main staircase must transition to upper floor 2');
  assert.equal(cur12.y, floorToY(2), 'player y must snap to upper floor height at stair top');

  // Attic staircase 2 -> 3
  let cur23 = { floor: 2 as FloorIndex, x: STAIR23_X1 + 0.5, z: STAIR_Z_MAX + 0.8, y: floorToY(2) };
  for (let i = 0; i < 20; i++) {
    cur23 = moveWithCollision(world, cur23.floor, cur23.x, cur23.z, 0, -0.22, 0.25, false);
  }
  assert.equal(cur23.floor, 3, 'walking north up attic staircase must transition to attic floor 3');
  assert.equal(cur23.y, floorToY(3), 'player y must snap to attic floor height at stair top');
});

test('4-floor BFS connects Master Bedroom spawn to all wings across Basement, Ground, Upper, and Attic floors', () => {
  const floors = createMapFloors();
  const targets = [
    { name: 'cellar vault chest (basement)', floor: 0 as const, x: 4.5, z: 2.0 },
    { name: 'boiler fuse box (basement)', floor: 0 as const, x: 1.8, z: 9.5 },
    { name: 'basement hall (basement)', floor: 0 as const, x: 10.5, z: 10.5 },
    { name: 'front exit door (ground)', floor: 1 as const, x: 8.0, z: 12.2 },
    { name: 'parlor lounge (ground)', floor: 1 as const, x: 2.8, z: 9.5 },
    { name: 'dining room (ground)', floor: 1 as const, x: 2.8, z: 2.4 },
    { name: 'clock lounge (ground)', floor: 1 as const, x: 8.2, z: 2.6 },
    { name: 'kitchen (ground)', floor: 1 as const, x: 14.0, z: 3.0 },
    { name: 'pantry falling cans (ground)', floor: 1 as const, x: 14.2, z: 6.5 },
    { name: 'back courtyard dig mound (ground)', floor: 1 as const, x: 15.0, z: 10.6 },
    { name: 'bathroom (upper)', floor: 2 as const, x: 3.2, z: 2.4 },
    { name: 'study & library (upper)', floor: 2 as const, x: 12.2, z: 2.4 },
    { name: 'secret study vault (upper)', floor: 2 as const, x: 14.4, z: 5.8 },
    { name: 'attic shrine crate (attic)', floor: 3 as const, x: 14.0, z: 2.4 },
    { name: 'water tank loft (attic)', floor: 3 as const, x: 11.4, z: 10.8 },
    { name: 'attic storage (attic)', floor: 3 as const, x: 2.8, z: 2.8 },
  ];

  for (const t of targets) {
    const path = findPathBFS(floors, PLAYER_SPAWN.floor, PLAYER_SPAWN.x, PLAYER_SPAWN.z, t.floor, t.x, t.z);
    assert.ok(path.length > 0, `expected BFS path to ${t.name}`);
  }
});

test('Study secret sliding bookcase toggles open and Pantry falling cans trigger Granny investigation', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 42);
  // Test Study secret sliding bookcase at (2:14,4)
  const bookcase = world.doors['2:14,4'];
  assert.ok(bookcase && bookcase.isSecretBookcase, 'Study secret sliding bookcase must exist');
  assert.equal(bookcase.open, false);

  world.player.floor = 2;
  world.player.x = 14.5;
  world.player.z = 3.4;
  world.player.y = floorToY(2);
  world.player.angle = Math.PI / 2; // facing south toward bookcase
  assert.equal(tryInteract(world), true);
  assert.equal(bookcase.open, true, 'interacting with secret bookcase must slide it open');

  // Test Pantry falling cans noise trap on Ground Floor (1)
  world.entity.floor = 1;
  world.entity.x = 8.0;
  world.entity.z = 10.4;
  world.entity.y = floorToY(1);
  world.entity.mode = 'patrol';

  world.player.floor = 1;
  world.player.x = 14.2;
  world.player.z = 6.5;
  world.player.y = floorToY(1);
  const idleInput = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };
  stepSimulation(world, idleInput, 0.05);
  const trap = world.noiseTraps.find((t) => t.uid === 'cans_pantry')!;
  assert.equal(trap.triggered, true, 'stepping into Pantry cans must trigger the noise trap');
  assert.equal(world.entity.mode, 'investigate', 'falling cans trap must alert Granny');
});

test('Granny-style locked interaction hides spoilers until clicked and reports required tool', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 12);
  // Stand in front of Study Iron Safe (floor 2, x=11.0, z=3.7) facing South
  const safe = world.fixtures.find((f) => f.uid === 'safe_study')!;
  world.player.floor = safe.floor;
  world.player.x = safe.x;
  world.player.z = safe.z - 0.85;
  world.player.y = floorToY(safe.floor);
  world.player.angle = Math.PI / 2; // facing South toward safe
  world.player.heldItemUid = null;

  const prompt = findNearestInteractable(world);
  assert.ok(prompt, 'safe prompt should appear');
  assert.equal(prompt.canAct, true, 'locked safe should be clickable to inspect');
  assert.equal(prompt.sublabel, '', 'safe prompt should not spoil required item before clicking');

  assert.equal(tryInteract(world), false);
  assert.match(world.statusMessage, /Iron Safe Key/i, 'clicking locked safe should tell player what is needed');
});

test('noise hearing respects custom multiplier and floor penalty', () => {
  const quietSettings = { ...DEFAULT_SETTINGS, ...DIFFICULTY_PRESETS.easy, hearingMultiplier: 0.5 };
  const world = createInitialWorldState(quietSettings, 7);
  world.entity.floor = 1;
  world.entity.x = 7.5;
  world.entity.z = 10.4;
  world.entity.y = floorToY(1);

  // Same floor, 6 tiles away: outside 0.5 * 10 = 5
  emitNoise(world, 1, 13.5, 10.4, 10, 'test');
  assert.equal(world.entity.mode, 'patrol');

  // Higher hearing sensitivity triggers investigate
  world.settings.hearingMultiplier = 1.2;
  emitNoise(world, 1, 13.5, 10.4, 10, 'bottle');
  assert.equal(world.entity.mode, 'investigate');
});

test('hiding inside wardrobe keeps player safe from entity LOS and chasing suppresses status banner', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 11);
  const wardrobe = world.fixtures.find((f) => f.uid === 'wardrobe_bedroom')!;
  world.player.floor = wardrobe.floor;
  world.player.x = wardrobe.x;
  world.player.z = wardrobe.z - 0.6;
  world.player.y = floorToY(wardrobe.floor);
  world.player.hidingInFixtureUid = wardrobe.uid;
  world.entity.floor = wardrobe.floor;
  world.entity.sawPlayerHideIn = null;
  world.entity.x = wardrobe.x + 1.4;
  world.entity.z = wardrobe.z - 0.6;
  world.entity.y = floorToY(wardrobe.floor);
  world.entity.dirX = -1;
  world.entity.dirZ = 0;

  assert.equal(hasLineOfSight(world.floors, world.doors, 2, wardrobe.x + 1.4, wardrobe.z - 0.6, 2, wardrobe.x, wardrobe.z - 0.6, 5), true);
  updateEntityAI(world, 0.1);
  assert.notEqual(world.entity.mode, 'chase');
  assert.notEqual(world.entity.mode, 'telegraph');

  // When unhidden and spotted, Granny enters telegraph/chase WITHOUT showing "She saw you" status text
  world.player.hidingInFixtureUid = null;
  world.entity.x = wardrobe.x + 1.4;
  world.entity.z = wardrobe.z - 0.6;
  world.entity.dirX = -1;
  world.entity.dirZ = 0;
  world.statusMessage = '';
  world.statusTimer = 0;
  updateEntityAI(world, 0.1);
  assert.equal(world.entity.mode, 'telegraph');
  assert.equal(world.statusMessage, '', 'spotting player must rely on music/audio instead of "She saw you" banner');
});

test('glass bottle shatter lures entity and salt flare stuns nearby entity', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 15);
  const bottle = world.items.find((i) => i.itemId === 'glass_bottle')!;
  world.player.heldItemUid = bottle.uid;
  world.player.floor = 1;
  world.player.x = 8.0;
  world.player.z = 11.2;
  world.player.y = floorToY(1);
  world.player.angle = -Math.PI / 2;
  world.entity.floor = 1;
  world.entity.x = 8.0;
  world.entity.z = 8.5;
  world.entity.y = floorToY(1);

  assert.equal(dropOrThrowItem(world), true);
  assert.equal(world.stats.bottlesThrown, 1);
  assert.equal(world.entity.mode, 'investigate');

  const flare = world.items.find((i) => i.itemId === 'ward_flare')!;
  world.player.heldItemUid = flare.uid;
  assert.equal(useHeldUtilityItem(world), true);
  assert.equal(world.entity.mode, 'stunned');
});

test('full 5-lock front door escape triggers victory', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 22);
  world.locks.planksRemoved = true;
  world.locks.alarmDisabled = true;
  world.locks.padlockOpened = true;
  world.locks.keypadUnlocked = true;
  assert.equal(isExitFullyUnlocked(world.locks), false);
  assert.equal(countUnlockedLocks(world.locks), 4);

  const master = world.items.find((i) => i.itemId === 'master_key')!;
  master.hiddenIn = undefined;
  world.player.heldItemUid = master.uid;
  world.player.floor = GROUND_FLOOR;
  world.player.x = 8.0;
  world.player.z = 12.2;
  world.player.y = floorToY(GROUND_FLOOR);
  world.player.angle = Math.PI / 2; // facing south Front Exit Door

  assert.equal(tryInteract(world), true);
  assert.equal(isExitFullyUnlocked(world.locks), true);
  assert.equal(tryInteract(world), true);
  assert.equal(world.phase, 'victory');
});

test('caught progresses Days and triggers gameover on final day while preserving unlocked locks', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, maxDays: 2 }, 33);
  world.locks.planksRemoved = true;
  world.entity.floor = world.player.floor;
  world.entity.x = world.player.x + 0.4;
  world.entity.z = world.player.z;
  world.entity.y = world.player.y;
  world.entity.dirX = -1;
  world.entity.dirZ = 0;

  updateEntityAI(world, 0.05);
  assert.equal(world.entity.mode, 'telegraph', 'entity should emit telegraph windup before catching');

  for (let i = 0; i < 16; i++) {
    if (world.phase !== 'playing') break;
    updateEntityAI(world, 0.05);
  }
  assert.equal(world.phase, 'caught');
  assert.equal(world.stats.day, 1);

  resumeNextDay(world);
  assert.equal(world.phase, 'playing');
  assert.equal(world.stats.day, 2);
  assert.equal(world.locks.planksRemoved, true, 'unlocked door progress must persist across days');

  world.entity.floor = world.player.floor;
  world.entity.x = world.player.x + 0.4;
  world.entity.z = world.player.z;
  world.entity.y = world.player.y;
  for (let i = 0; i < 18; i++) {
    if (world.phase !== 'playing') break;
    updateEntityAI(world, 0.05);
  }
  assert.equal(world.phase, 'gameover');
});

test('ghost mode disables entity chase and survives idle simulation', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, ...DIFFICULTY_PRESETS.ghost }, 55);
  const idleInput = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };
  for (let i = 0; i < 60; i++) {
    stepSimulation(world, idleInput, 0.05);
  }
  assert.equal(world.phase, 'playing');
  assert.equal(world.entity.mode, 'disabled');
});

test('4-floor BFS enters stairs cleanly at bottom going UP and top going DOWN', () => {
  const floors = createMapFloors();

  // Floor 0 -> Floor 1 UP (Basement -> Ground)
  const up01 = findPathBFS(floors, 0, STAIR01_X1 + 0.5, STAIR_Z_MAX + 1.5, 1, STAIR01_X1 + 0.5, STAIR_Z_MIN - 0.5);
  assert.ok(up01.length > 0, 'path 0->1 must exist');
  const firstStairUp01 = up01.find((p) => p.floor === 0 && p.z >= STAIR_Z_MIN && p.z < STAIR_Z_MAX + 1);
  assert.ok(firstStairUp01 && firstStairUp01.z >= STAIR_Z_MAX, `expected stair entry near z=${STAIR_Z_MAX}, got ${JSON.stringify(firstStairUp01)}`);

  // Floor 1 -> Floor 0 DOWN
  const down10 = findPathBFS(floors, 1, STAIR01_X1 + 0.5, STAIR_Z_MIN - 0.5, 0, STAIR01_X1 + 0.5, STAIR_Z_MAX + 1.5);
  assert.ok(down10.length > 0, 'path 1->0 must exist');
  const firstStairDown10 = down10.find((p) => p.floor === 1 && p.z >= STAIR_Z_MIN && p.z < STAIR_Z_MAX + 1);
  assert.ok(firstStairDown10 && firstStairDown10.z <= STAIR_Z_MIN + 1, `expected stair entry near top z=${STAIR_Z_MIN} on Floor 1, got ${JSON.stringify(firstStairDown10)}`);
  const firstFloor0 = down10.find((p) => p.floor === 0);
  assert.ok(firstFloor0 && firstFloor0.z >= STAIR_Z_MAX + 1, `expected exit onto Floor 0 landing, got ${JSON.stringify(firstFloor0)}`);

  // Floor 1 -> Floor 2 UP (Ground -> Upper)
  const up12 = findPathBFS(floors, 1, STAIR12_X1 + 0.5, STAIR_Z_MAX + 1.5, 2, STAIR12_X1 + 0.5, STAIR_Z_MIN - 0.5);
  assert.ok(up12.length > 0, 'path 1->2 must exist');

  // Floor 2 -> Floor 1 DOWN
  const down21 = findPathBFS(floors, 2, STAIR12_X1 + 0.5, STAIR_Z_MIN - 0.5, 1, STAIR12_X1 + 0.5, STAIR_Z_MAX + 1.5);
  assert.ok(down21.length > 0, 'path 2->1 must exist');

  // Floor 2 -> Floor 3 UP (Upper -> Attic)
  const up23 = findPathBFS(floors, 2, STAIR23_X1 + 0.5, STAIR_Z_MAX + 1.5, 3, STAIR23_X1 + 0.5, STAIR_Z_MIN - 0.5);
  assert.ok(up23.length > 0, 'path 2->3 must exist');

  // Floor 3 -> Floor 2 DOWN
  const down32 = findPathBFS(floors, 3, STAIR23_X1 + 0.5, STAIR_Z_MIN - 0.5, 2, STAIR23_X1 + 0.5, STAIR_Z_MAX + 1.5);
  assert.ok(down32.length > 0, 'path 3->2 must exist');
});

test('cross-stair line of sight works between landings and stairwells', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 77);
  assert.equal(
    hasLineOfSight(world.floors, world.doors, 1, STAIR01_X1 + 0.5, STAIR_Z_MIN - 0.5, 0, STAIR01_X1 + 0.5, STAIR_Z_MAX - 0.5, 7),
    true,
    'Granny at Ground landing must see player on the basement staircase below'
  );
  assert.equal(
    hasLineOfSight(world.floors, world.doors, 0, STAIR01_X1 + 0.5, STAIR_Z_MAX - 0.5, 1, STAIR01_X1 + 0.5, STAIR_Z_MIN - 0.5, 7),
    true,
    'Granny on basement stair must see player at the ground landing'
  );
});

test('Granny physically climbs UP and DOWN stairs smoothly, emits footsteps, never floats, and opens doors', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entitySpeed: 1.15 }, 88);
  const testDoor = world.doors['1:5,10'];
  if (testDoor) {
    testDoor.open = false;
  }

  world.entity.floor = 1;
  world.entity.x = 2.5;
  world.entity.z = 2.5;
  world.entity.y = floorToY(1);
  world.entity.dirX = 1;
  world.entity.dirZ = 0;

  world.player.floor = 2;
  world.player.x = STAIR12_X1 + 0.5;
  world.player.z = STAIR_Z_MIN - 0.5;
  world.player.y = floorToY(2);
  world.player.hidingInFixtureUid = null;

  emitNoise(world, 2, STAIR12_X1 + 0.5, STAIR_Z_MIN - 0.5, 18, 'footstep');
  assert.equal(world.entity.mode, 'investigate');

  let climbedUp = false;
  let maxY = floorToY(1);
  let footstepEvents = 0;
  for (let i = 0; i < 320; i++) {
    world.pendingAudio = [];
    updateEntityAI(world, 0.05);
    assert.equal(
      world.entity.y,
      getFloorHeightAt(world.entity.x, world.entity.z, world.entity.floor),
      'Granny entity.y must always snap accurately to floor/stair elevation'
    );
    if (world.pendingAudio.some((c) => c.type === 'footstep_entity')) {
      footstepEvents += 1;
    }
    const curFloor = world.entity.floor as number;
    if (world.entity.y > maxY) maxY = world.entity.y;
    if (curFloor === 2 && world.entity.y >= floorToY(2) - 0.05) {
      climbedUp = true;
      break;
    }
  }
  assert.ok(footstepEvents > 2, 'Granny must emit audible footstep cues while moving');
  assert.equal(climbedUp, true, `expected Granny to climb smoothly onto Floor 2 (maxY=${maxY.toFixed(2)}, final=${world.entity.floor}:${world.entity.x.toFixed(2)},${world.entity.z.toFixed(2)},y=${world.entity.y.toFixed(2)})`);
  if (testDoor) {
    assert.equal(testDoor.open, true, 'Granny must auto-open closed door on her path');
  }

  // Now lure Granny back DOWN onto Ground Floor
  world.player.floor = 1;
  world.player.x = STAIR12_X1 + 0.5;
  world.player.z = STAIR_Z_MAX + 2.5;
  world.player.y = floorToY(1);
  world.entity.mode = 'investigate';
  world.entity.targetFloor = 1;
  world.entity.targetX = STAIR12_X1 + 0.5;
  world.entity.targetZ = STAIR_Z_MAX + 1.5;
  world.entity.path = [];
  world.entity.repathTimer = 0;

  let climbedDown = false;
  let minY = world.entity.y;
  for (let i = 0; i < 280; i++) {
    updateEntityAI(world, 0.05);
    assert.equal(
      world.entity.y,
      getFloorHeightAt(world.entity.x, world.entity.z, world.entity.floor),
      'Granny entity.y must always match floor/stair height descending'
    );
    const curFloor = world.entity.floor as number;
    if (world.entity.y < minY) minY = world.entity.y;
    if (curFloor === 1 && world.entity.y <= floorToY(1) + 0.15) {
      climbedDown = true;
      break;
    }
  }
  assert.equal(climbedDown, true, `expected Granny to climb smoothly down to Floor 1 (minY=${minY.toFixed(2)}, final=${world.entity.floor}:${world.entity.x.toFixed(2)},${world.entity.z.toFixed(2)},y=${world.entity.y.toFixed(2)})`);
});

test('crawlspace tile 13 blocks standing player and Granny but allows crouching player cleanly without wall clipping', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 101);
  // Floor 2 Master Bedroom <-> Upper Hall crawlway at (5, 11)
  assert.equal(world.floors[2][11][5], 13);
  assert.equal(
    isWalkableForEntity(world.floors, 2, 5, 11),
    false,
    'Granny must not walk through low crouch-only crawlspaces'
  );

  // Standing player attempting to enter tile (5,11) from Bedroom (4.6, 11.5) stops near entrance lip
  const standAttempt = moveWithCollision(world, 2, 4.6, 11.5, 0.7, 0, PLAYER_RADIUS, false, false);
  assert.ok(standAttempt.x < 5.0, `standing player must be blocked from crawlspace, got x=${standAttempt.x}`);

  // Crouching player enters cleanly along center bore
  const crouchAttempt = moveWithCollision(world, 2, 4.6, 11.5, 0.7, 0, PLAYER_RADIUS, false, true);
  assert.ok(crouchAttempt.x > 5.0, `crouching player must enter crawlspace, got x=${crouchAttempt.x}`);

  // Crouching player inside crawlspace CANNOT clip laterally into solid crawlway side walls ([0..0.292], [0.708..1])
  let cz = 11.5;
  for (let i = 0; i < 20; i++) {
    const res = moveWithCollision(world, 2, 5.5, cz, 0, 0.12, PLAYER_RADIUS, false, true);
    cz = res.z;
  }
  assert.ok(cz <= 11.708 - PLAYER_RADIUS + 0.01, `crouching player must stay strictly inside crawl tunnel bore, got z=${cz}`);
  assert.ok(cz >= 11.292 + PLAYER_RADIUS - 0.01, `crouching player must stay strictly inside crawl tunnel bore, got z=${cz}`);

  // Player cannot stand up while still inside crawlspace
  world.player.floor = 2;
  world.player.x = 5.5;
  world.player.z = 11.5;
  world.player.y = floorToY(2);
  world.player.crouching = true;
  stepSimulation(
    world,
    {
      forward: 0,
      strafe: 0,
      turn: 0,
      turnDelta: 0,
      pitchDelta: 0,
      sprint: false,
      crouchToggle: true,
      interactPressed: false,
      dropPressed: false,
      flashlightPressed: false,
      flarePressed: false,
    },
    0.05
  );
  assert.equal(world.player.crouching, true, 'player must remain crouched inside low crawlspace');
});

test('under-table hiding spot protects player from Granny LOS', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 102);
  const diningTable = world.fixtures.find((f) => f.type === 'table')!;
  assert.ok(diningTable, 'at least one crouch-under hiding table fixture must exist');

  world.player.floor = diningTable.floor;
  world.player.x = diningTable.x;
  world.player.z = diningTable.z;
  world.player.y = floorToY(diningTable.floor);
  world.player.hidingInFixtureUid = diningTable.uid;

  world.entity.floor = diningTable.floor;
  world.entity.x = diningTable.x - 1.2;
  world.entity.z = diningTable.z;
  world.entity.y = floorToY(diningTable.floor);
  world.entity.sawPlayerHideIn = null;
  world.entity.dirX = 1;
  world.entity.dirZ = 0;

  updateEntityAI(world, 0.1);
  assert.notEqual(world.entity.mode, 'chase');
  assert.notEqual(world.entity.mode, 'telegraph');
});

test('animated cutscenes handle caught -> Day 2 wake and final-day die -> gameover', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, maxDays: 2 }, 103);
  world.animateCutscenes = true;

  const idle = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };

  // Catch player on Day 1
  world.entity.floor = world.player.floor;
  world.entity.x = world.player.x + 0.35;
  world.entity.z = world.player.z;
  world.entity.y = world.player.y;
  for (let i = 0; i < 20; i++) {
    stepSimulation(world, idle, 0.05);
    if (world.cutscene.kind === 'caught') break;
  }
  assert.equal(world.cutscene.kind, 'caught', 'catching player with animateCutscenes must launch caught cutscene');
  assert.equal(world.phase, 'playing', 'phase stays playing during live caught cutscene');

  // Step through caught cutscene -> auto advances to Day 2 wake cutscene
  for (let i = 0; i < 60; i++) {
    stepSimulation(world, idle, 0.05);
    if ((world.cutscene.kind as string) === 'wake') break;
  }
  assert.equal(world.stats.day, 2, 'caught cutscene must advance to Day 2 automatically');
  assert.equal(world.cutscene.kind, 'wake', 'Day 2 must start with bed-wake cutscene');

  // Finish wake cutscene
  for (let i = 0; i < 60; i++) {
    stepSimulation(world, idle, 0.05);
    if ((world.cutscene.kind as string) === 'none') break;
  }
  assert.equal(world.cutscene.kind, 'none');

  // Catch player on final Day 2 -> die cutscene -> gameover
  world.entity.floor = world.player.floor;
  world.entity.x = world.player.x + 0.35;
  world.entity.z = world.player.z;
  world.entity.y = world.player.y;
  for (let i = 0; i < 25; i++) {
    stepSimulation(world, idle, 0.05);
    if ((world.cutscene.kind as string) === 'die') break;
  }
  assert.equal(world.cutscene.kind, 'die', 'final-day catch must play die collapse cutscene');

  for (let i = 0; i < 80; i++) {
    stepSimulation(world, idle, 0.05);
    if ((world.phase as string) === 'gameover') break;
  }
  assert.equal(world.phase, 'gameover', 'die cutscene must transition to gameover when complete');
});

test('doors allow close approach without freezing in mid-air and slide smoothly when open', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 104);
  // Ground Floor Parlor-Foyer door (1:5,10) starts CLOSED, vertical orientation
  const door = world.doors['1:5,10'];
  assert.ok(door && !door.open, 'Parlor-Foyer door (1:5,10) must start closed');

  // Walk close to closed door from Parlor (4.5 -> toward x=5.5, z=10.5)
  let px = 4.5;
  for (let i = 0; i < 16; i++) {
    const res = moveWithCollision(world, 1, px, 10.5, 0.08, 0, PLAYER_RADIUS, false, false);
    px = res.x;
  }
  assert.ok(px >= 5.28 && px < 5.46, `player must walk right up to closed door panel, got x=${px.toFixed(3)}`);

  // Open door partway (>= 0.45) and approach slightly off-center (z=10.28); corner slide assist guides cleanly through
  door.open = true;
  door.openAmount = 0.6;
  let sx = 4.8;
  let sz = 10.28;
  for (let i = 0; i < 24; i++) {
    const res = moveWithCollision(world, 1, sx, sz, 0.08, 0, PLAYER_RADIUS, false, false);
    sx = res.x;
    sz = res.z;
  }
  assert.ok(sx > 5.75, `player must slide smoothly through open doorway even slightly off-center, got x=${sx.toFixed(3)}, z=${sz.toFixed(3)}`);
});

test('solid props block player walk-through while spawn and item anchors remain unobstructed', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 105);

  assert.equal(
    canCircleStand(world, PLAYER_SPAWN.floor, PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_RADIUS, false),
    true,
    'player spawn must remain unobstructed by solid props'
  );

  for (const anchor of ITEM_SPAWN_ANCHORS) {
    assert.equal(
      canCircleStand(world, anchor.floor, anchor.x, anchor.z, PLAYER_RADIUS, false),
      true,
      `item spawn anchor f${anchor.floor} (${anchor.x},${anchor.z}) in ${anchor.roomId} must remain clear of solid props`
    );
  }

  // Approach Bathroom tub (floor 2, x=2.4, z=1.38) from south (z=2.3) -> must block before center
  let tz = 2.3;
  for (let i = 0; i < 16; i++) {
    const res = moveWithCollision(world, 2, 2.4, tz, 0, -0.08, PLAYER_RADIUS, false, false);
    tz = res.z;
  }
  assert.ok(tz >= 1.55, `player must be blocked by solid bathroom tub, got z=${tz.toFixed(3)}`);
});

test('hiding rotates camera outward toward open room and floor 2 item drop lures floor 1 Granny', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 106);

  // Hiding inside Master Bedroom wardrobe (rotY = Math.PI -> front faces North -Z -> angle = -Math.PI/2)
  const wardrobe = world.fixtures.find((f) => f.uid === 'wardrobe_bedroom')!;
  world.player.floor = wardrobe.floor;
  world.player.x = wardrobe.x;
  world.player.z = wardrobe.z - 0.8;
  world.player.y = floorToY(wardrobe.floor);
  world.player.angle = Math.PI / 2; // looking at wardrobe South
  world.player.pitch = 0.4;
  assert.equal(tryInteract(world), true);
  assert.equal(world.player.pitch, 0, 'hiding must level pitch');
  assert.ok(Math.sin(world.player.angle) < -0.9, `wardrobe hide must look outward north (-Z), got angle=${world.player.angle.toFixed(2)}`);

  // Un-hide then drop hammer on Floor 2 while Granny is downstairs on Floor 1
  assert.equal(tryInteract(world), true);
  const hammer = world.items.find((i) => i.itemId === 'hammer')!;
  hammer.hiddenIn = undefined;
  world.player.heldItemUid = hammer.uid;
  world.entity.floor = 1;
  world.entity.x = 14.0;
  world.entity.z = 3.2;
  world.entity.y = floorToY(1);
  world.entity.mode = 'patrol';

  assert.equal(dropOrThrowItem(world), true);
  assert.equal(world.entity.mode, 'investigate', 'item drop on Floor 2 must lure Granny from Floor 1');
  assert.equal(world.entity.targetFloor, 2, 'Granny must target Floor 2 noise location');
  assert.ok(world.entity.modeTimer >= 20, 'house-wide noise investigation timer must last >= 20s');
});

test('tools start hidden inside drawers, opening slides drawer and reveals tool, closing re-hides uncollected tool', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 107);
  const drawer = world.fixtures.find((f) => f.uid === 'drawer_master')!;
  const hammer = world.items.find((i) => i.itemId === 'hammer')!;
  assert.equal(hammer.hiddenIn, 'drawer_master', 'hammer must start hidden inside Master Bedroom drawers');

  // Stand directly south of drawer_master looking North (-Z)
  world.player.floor = drawer.floor;
  world.player.x = drawer.x;
  world.player.z = drawer.z + 0.85;
  world.player.y = floorToY(drawer.floor);
  world.player.angle = -Math.PI / 2;

  const openPrompt = findNearestInteractable(world);
  assert.ok(openPrompt && openPrompt.targetId === 'drawer_master' && openPrompt.actionText === 'Open');
  assert.equal(tryInteract(world), true);
  assert.equal(drawer.opened, true);
  assert.equal(hammer.hiddenIn, undefined, 'opening drawer must reveal hidden hammer');

  // Next prompt while looking into open tray focuses on picking up the exposed hammer!
  const grabPrompt = findNearestInteractable(world);
  assert.ok(grabPrompt && grabPrompt.kind === 'pickup' && grabPrompt.targetId === hammer.uid);

  // Move to another drawer with an item and verify opening reveals item
  const shovel = world.items.find((i) => i.itemId === 'shovel')!;
  assert.ok(shovel.hiddenIn && shovel.hiddenIn.startsWith('drawer_'), 'shovel must start hidden in a drawer');
  const shovelDrawer = world.fixtures.find((f) => f.uid === shovel.hiddenIn)!;
  world.player.floor = shovelDrawer.floor;
  world.player.x = shovelDrawer.x + Math.sin(shovelDrawer.rotationY) * 0.9;
  world.player.z = shovelDrawer.z + Math.cos(shovelDrawer.rotationY) * 0.9;
  world.player.y = floorToY(shovelDrawer.floor);
  world.player.angle = Math.atan2(-Math.cos(shovelDrawer.rotationY), -Math.sin(shovelDrawer.rotationY));
  assert.equal(tryInteract(world), true);
  assert.equal(shovelDrawer.opened, true);
  assert.equal(shovel.hiddenIn, undefined);
});

test('courtyard dirt mound requires Iron Shovel and unearths Brass Padlock Key', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  const mound = world.fixtures.find((f) => f.uid === 'dig_courtyard')!;
  const padlockKey = world.items.find((i) => i.itemId === 'padlock_key')!;
  const shovel = world.items.find((i) => i.itemId === 'shovel')!;
  assert.ok(mound && mound.floor === GROUND_FLOOR && mound.roomId === 'courtyard');
  assert.equal(padlockKey.hiddenIn, 'dig_courtyard', 'padlock key must start buried under courtyard dig spot');

  world.player.floor = GROUND_FLOOR;
  world.player.x = mound.x - 0.85;
  world.player.z = mound.z;
  world.player.y = floorToY(GROUND_FLOOR);
  world.player.angle = 0;
  world.player.heldItemUid = null;

  // Trying without shovel gives helpful prompt & keeps mound unopened
  assert.equal(tryInteract(world), false);
  assert.equal(mound.opened, false);
  assert.match(world.statusMessage, /Shovel/i);

  // Equip shovel -> dig -> unearths Brass Padlock Key & alerts Granny
  shovel.hiddenIn = undefined;
  world.player.heldItemUid = shovel.uid;
  world.entity.floor = GROUND_FLOOR;
  world.entity.x = 12.2;
  world.entity.z = 10.4;
  world.entity.y = floorToY(GROUND_FLOOR);
  world.entity.mode = 'patrol';

  assert.equal(tryInteract(world), true);
  assert.equal(mound.opened, true);
  assert.equal(padlockKey.hiddenIn, undefined, 'digging mound must reveal Brass Padlock Key');
  assert.equal(world.entity.mode, 'investigate', 'digging in dirt must emit noise Granny hears');
});

test('interact prompt respects line-of-sight so drawers do not bleed through walls', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  const drawer = world.fixtures.find((f) => f.uid === 'drawer_master')!;
  // Stand in Bathroom (z=3.6) north of double solid wall separating Bathroom and Master Bedroom (drawer at z=6.32)
  world.player.floor = drawer.floor;
  world.player.x = drawer.x;
  world.player.z = 3.6;
  world.player.y = floorToY(drawer.floor);
  world.player.angle = Math.PI / 2; // facing south straight at the drawer behind the wall
  const blockedPrompt = findNearestInteractable(world, 3.5);
  assert.notEqual(blockedPrompt?.targetId, 'drawer_master', 'drawer behind solid wall must not produce prompt');
});

test('granny hears cross-floor loud noises, emits granny_heard cue, and routes cross-floor path', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  world.entity.floor = 1;
  world.entity.x = 8.0;
  world.entity.z = 10.5;
  world.entity.y = floorToY(1);
  world.entity.mode = 'patrol';
  world.pendingAudio = [];

  emitNoise(world, 3, 8.0, 10.5, 8.0, 'item_drop');
  assert.equal(world.entity.mode, 'investigate', 'Granny must investigate cross-floor loud drop');
  assert.equal(world.entity.targetFloor, 3);
  assert.ok(world.entity.modeTimer >= 30, 'investigate timer must last long enough for cross-floor travel');
  assert.ok(world.entity.path.length > 0, 'Granny must compute a valid cross-floor path');
  assert.ok(
    world.pendingAudio.some((c) => c.type === 'granny_heard'),
    'alerted Granny must emit subtle granny_heard cue'
  );
});

test('hiding inside wardrobe lets player pan left and right smoothly within peek arc', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  const wardrobe = world.fixtures.find((f) => f.uid === 'wardrobe_bedroom')!;
  world.player.floor = wardrobe.floor;
  world.player.x = wardrobe.x + 0.6;
  world.player.z = wardrobe.z;
  world.player.y = floorToY(wardrobe.floor);
  world.player.angle = Math.PI;
  assert.equal(tryInteract(world), true);
  assert.equal(world.player.hidingInFixtureUid, wardrobe.uid);

  const startAngle = world.player.angle;
  const idleInput = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0.65,
    pitchDelta: 0.15,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };
  stepSimulation(world, idleInput, 0.05);
  assert.ok(Math.abs(world.player.angle - startAngle) > 0.4, 'player must be able to look right while hiding');
  assert.ok(world.player.pitch > 0.1, 'player must be able to look up/down while hiding');
});

test('bear traps pin player, summon Granny, allow prying free, and stun Granny when stepped on', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  const trap = world.bearTraps[0];
  trap.armed = true;
  trap.cooldown = 0;

  world.player.floor = trap.floor;
  world.player.x = trap.x;
  world.player.z = trap.z;
  world.player.y = floorToY(trap.floor);
  world.entity.floor = 1;
  world.entity.x = 2.5;
  world.entity.z = 11.0;
  world.entity.y = floorToY(1);
  world.entity.mode = 'patrol';

  const zeroInput = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };
  stepSimulation(world, zeroInput, 0.05);
  assert.equal(trap.armed, false, 'stepping on armed trap snaps it shut');
  assert.ok(world.player.trappedTimer > 0, 'player must be pinned in trap');
  assert.equal(world.entity.mode, 'investigate', 'bear trap snap must summon Granny');

  // Mash interact to pry free
  for (let i = 0; i < 4; i++) tryInteract(world);
  assert.equal(world.player.trappedTimer, 0, 'mashing interact must free player');

  // Re-arm and let Granny step in it
  trap.armed = true;
  trap.cooldown = 0;
  world.entity.floor = trap.floor;
  world.entity.x = trap.x;
  world.entity.z = trap.z;
  world.entity.y = floorToY(trap.floor);
  world.entity.mode = 'patrol';
  world.player.floor = 1;
  world.player.y = floorToY(1);
  world.player.x = 8.0;
  world.player.z = 10.5;
  updateEntityAI(world, 0.05);
  assert.equal(world.entity.mode, 'stunned', 'armed bear trap must stun Granny');
  assert.ok(world.entity.stunTimer >= 4.5);
});

test('escape cutscene triggers cleanly on unlocked exit door and finishes in victory', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 108);
  world.animateCutscenes = true;
  world.locks = {
    planksRemoved: true,
    alarmDisabled: true,
    padlockOpened: true,
    keypadUnlocked: true,
    deadboltUnlocked: true,
  };
  world.player.floor = GROUND_FLOOR;
  world.player.x = 8.0;
  world.player.z = 12.2;
  world.player.y = floorToY(GROUND_FLOOR);
  world.player.angle = Math.PI / 2;

  assert.equal(tryInteract(world), true);
  assert.equal(world.cutscene.kind, 'escape', 'fully unlocked exit must start escape cutscene');
  assert.equal(world.phase, 'playing');

  const zeroInput = {
    forward: 0,
    strafe: 0,
    turn: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprint: false,
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
  };
  for (let i = 0; i < 90; i++) stepSimulation(world, zeroInput, 0.05);
  assert.equal(world.cutscene.kind, 'none');
  assert.equal(world.phase, 'victory', 'escape cutscene must finish in victory state');
});
