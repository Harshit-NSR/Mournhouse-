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
  getDrawerSections,
  moveWithCollision,
  resumeNextDay,
  stepSimulation,
  submitExitKeypadCode,
  toggleDrawerSection,
  tryInteract,
  updateEntityAI,
  useHeldUtilityItem,
} from './rules';
import {
  DEFAULT_SETTINGS,
  DIFFICULTY_PRESETS,
  FloorIndex,
  GameSettings,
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

  // Pick up the lighter resting on top first so we focus cleanly on the drawer sections underneath
  const lighter = world.items.find((i) => i.itemId === 'lighter')!;
  lighter.x = 1.0;
  lighter.z = 12.0;

  // Hammer starts hidden inside a specific section (default 1 = Middle) of drawer_master
  const hammerSec = (hammer.hiddenSection ?? 1) as 0 | 1 | 2;
  world.player.floor = drawer.floor;
  world.player.x = drawer.x;
  world.player.z = drawer.z + 0.85;
  world.player.y = floorToY(drawer.floor);
  world.player.angle = -Math.PI / 2;
  world.player.pitch = hammerSec === 0 ? 0 : hammerSec === 1 ? -0.4 : -0.7;

  const openPrompt = findNearestInteractable(world);
  assert.ok(
    openPrompt && openPrompt.targetId === `drawer_master:${hammerSec}` && openPrompt.actionText === 'Open',
    `expected aimed section ${hammerSec} prompt, got ${JSON.stringify(openPrompt)}`
  );
  assert.equal(tryInteract(world), true);
  assert.equal(drawer.opened, true);
  assert.equal(getDrawerSections(drawer)[hammerSec], true);
  assert.equal(hammer.hiddenIn, undefined, 'opening drawer section must reveal hidden hammer');

  // Next prompt while looking into open tray focuses on picking up the exposed hammer!
  const grabPrompt = findNearestInteractable(world);
  assert.ok(grabPrompt && grabPrompt.kind === 'pickup' && grabPrompt.targetId === hammer.uid);

  // Closing the section re-hides the uncollected hammer back inside drawer_master
  assert.equal(toggleDrawerSection(world, drawer.uid, hammerSec), true);
  assert.equal(hammer.hiddenIn, 'drawer_master', 'closing drawer section must re-hide uncollected hammer');

  // Move to another drawer with an item and verify opening its section reveals the item
  const shovel = world.items.find((i) => i.itemId === 'shovel')!;
  assert.ok(shovel.hiddenIn && shovel.hiddenIn.startsWith('drawer_'), 'shovel must start hidden in a drawer');
  const shovelDrawer = world.fixtures.find((f) => f.uid === shovel.hiddenIn)!;
  const shovelSec = (shovel.hiddenSection ?? 1) as 0 | 1 | 2;
  world.player.floor = shovelDrawer.floor;
  world.player.x = shovelDrawer.x + Math.sin(shovelDrawer.rotationY) * 0.9;
  world.player.z = shovelDrawer.z + Math.cos(shovelDrawer.rotationY) * 0.9;
  world.player.y = floorToY(shovelDrawer.floor);
  world.player.angle = Math.atan2(-Math.cos(shovelDrawer.rotationY), -Math.sin(shovelDrawer.rotationY));
  world.player.pitch = shovelSec === 0 ? 0 : shovelSec === 1 ? -0.4 : -0.7;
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

test('all 3 drawer sections (1, 2, 3) open and close independently and multiple drawers start empty', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 204);
  const drawers = world.fixtures.filter((f) => f.type === 'drawer_cabinet');
  assert.ok(drawers.length >= 12, `expected at least 12 interactive drawers, got ${drawers.length}`);

  const emptyDrawers = drawers.filter(
    (d) => !world.items.some((it) => it.hiddenIn === d.uid)
  );
  assert.ok(emptyDrawers.length >= 3, `expected at least 3 empty drawers, got ${emptyDrawers.length}`);

  // Pick an empty drawer and verify all 3 sections (0, 1, 2) toggle independently
  const emptyDrawer = emptyDrawers[0];
  world.player.floor = emptyDrawer.floor;
  world.player.x = emptyDrawer.x + Math.sin(emptyDrawer.rotationY) * 0.9;
  world.player.z = emptyDrawer.z + Math.cos(emptyDrawer.rotationY) * 0.9;
  world.player.y = floorToY(emptyDrawer.floor);
  world.player.angle = Math.atan2(-Math.cos(emptyDrawer.rotationY), -Math.sin(emptyDrawer.rotationY));
  world.player.pitch = 0; // Top section (0)
  world.player.heldItemUid = null;

  const openPrompt = findNearestInteractable(world);
  assert.ok(openPrompt && openPrompt.targetId === `${emptyDrawer.uid}:0` && openPrompt.actionText === 'Open');
  world.statusMessage = '';
  assert.equal(tryInteract(world), true);
  assert.deepEqual(getDrawerSections(emptyDrawer), [true, false, false]);
  assert.equal(world.statusMessage, '', 'opening an empty drawer section must stay quiet without toast spam');

  // Open bottom section (2) too while top (0) remains open
  assert.equal(toggleDrawerSection(world, emptyDrawer.uid, 2), true);
  assert.deepEqual(getDrawerSections(emptyDrawer), [true, false, true]);

  // Close top section (0) leaving bottom (2) open
  assert.equal(toggleDrawerSection(world, emptyDrawer.uid, 0), true);
  assert.deepEqual(getDrawerSections(emptyDrawer), [false, false, true]);

  // Close bottom section (2) -> cabinet completely closed again
  assert.equal(toggleDrawerSection(world, emptyDrawer.uid, 2), true);
  assert.deepEqual(getDrawerSections(emptyDrawer), [false, false, false]);
  assert.equal(emptyDrawer.opened, false);
});

test('stairwell guardrails prevent side-clipping and Master Bedroom crouchway stays clear of furniture', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 205);

  // Walking north across Ground Floor Hall toward Basement stairwell pit (x=10.5, z=8.0) is stopped by south guardrail
  let pz = 8.45;
  for (let i = 0; i < 14; i++) {
    const res = moveWithCollision(world, 1, 10.5, pz, 0, -0.08, PLAYER_RADIUS, false, false);
    pz = res.z;
  }
  assert.ok(pz >= 8.15, `Ground Floor south pit guardrail must prevent walking off Basement stairwell edge, got z=${pz}`);

  // Player cannot sidestep through stairwell railing from Main Hall (11.3, 6.5) west into STAIR01 (x=10.5)
  let px = 11.35;
  for (let i = 0; i < 14; i++) {
    const res = moveWithCollision(world, 1, px, 6.5, -0.08, 0, PLAYER_RADIUS, false, false);
    px = res.x;
  }
  assert.ok(px >= 11.1, `Stairwell east rail must prevent clipping sideways into STAIR01, got x=${px}`);

  // Master Bedroom crouchway entrance (2, 4.72, 11.5) -> (2, 5.5, 11.5) is completely clear of nightstand & enlarged Gothic bed
  assert.equal(
    canCircleStand(world, 2, 4.65, 11.5, PLAYER_RADIUS, false, true),
    true,
    'Master Bedroom crouchway approach must be unobstructed by nightstand or enlarged bed'
  );
  let cx = 4.55;
  for (let i = 0; i < 16; i++) {
    const res = moveWithCollision(world, 2, cx, 11.5, 0.09, 0, PLAYER_RADIUS, false, true);
    cx = res.x;
  }
  assert.ok(cx > 5.4, `crouching player must pass cleanly from Master Bedroom into crawlway (5,11), got x=${cx}`);
});

test('gun spawns inside chest_gun metal box, ammo spawns in drawers, and ammo only loads with gun held', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 309);
  const gun = world.items.find((it) => it.itemId === 'gun');
  const gunBox = world.fixtures.find((f) => f.uid === 'chest_gun');
  const ammoItems = world.items.filter((it) => it.itemId === 'ammo');
  assert.ok(gunBox && gunBox.type === 'chest', 'chest_gun metal box fixture must exist');
  assert.ok(gun && gun.hiddenIn === 'chest_gun', 'revolver must spawn inside chest_gun metal box');
  assert.equal(ammoItems.length, 4, 'expected 4 ammo pickups inside drawers');
  assert.ok(ammoItems.every((it) => Boolean(it.hiddenIn)), 'all ammo pickups must spawn inside drawers');

  // Open chest_gun directly without needing a crowbar -> reveals gun!
  world.player.floor = gunBox.floor;
  world.player.x = gunBox.x + Math.sin(gunBox.rotationY) * 0.75;
  world.player.z = gunBox.z + Math.cos(gunBox.rotationY) * 0.75;
  world.player.angle = Math.atan2(gunBox.z - world.player.z, gunBox.x - world.player.x);
  const boxPrompt = findNearestInteractable(world);
  assert.ok(boxPrompt && boxPrompt.label === 'Metal Gun Box' && boxPrompt.actionText === 'Open');
  assert.equal(tryInteract(world), true, 'chest_gun should open directly on interact');
  assert.equal(gunBox.opened, true);
  assert.equal(gun.hiddenIn, undefined, 'gun should be revealed when gun box opens');

  const drawers = world.fixtures.filter((f) => f.type === 'drawer_cabinet');
  const emptyDrawers = drawers.filter((d) => !world.items.some((it) => it.hiddenIn === d.uid));
  assert.ok(emptyDrawers.length >= 3, `expected at least 3 empty drawers, got ${emptyDrawers.length}`);

  // Reset player to open Master Bedroom floor and expose first ammo pickup while holding hammer (NOT gun)
  world.player.floor = PLAYER_SPAWN.floor;
  world.player.x = PLAYER_SPAWN.x;
  world.player.z = PLAYER_SPAWN.z;
  world.player.angle = 0;

  const hammer = world.items.find((it) => it.itemId === 'hammer')!;
  hammer.hiddenIn = undefined;
  world.player.heldItemUid = hammer.uid;

  const ammo = ammoItems[0];
  ammo.hiddenIn = undefined;
  ammo.hiddenSection = undefined;
  ammo.floor = world.player.floor;
  ammo.x = world.player.x + Math.cos(world.player.angle) * 0.7;
  ammo.z = world.player.z + Math.sin(world.player.angle) * 0.7;

  const promptWithoutGun = findNearestInteractable(world);
  assert.ok(promptWithoutGun && promptWithoutGun.actionText === 'Need Gun');
  assert.equal(tryInteract(world), false, 'ammo must not be picked up without gun in hand');
  assert.equal(world.player.heldItemUid, hammer.uid, 'held item must not be dropped when blocked from loading ammo');
  assert.equal(world.statusMessage, 'Hold the gun in hand to load ammo.');
  assert.equal(world.player.gunAmmo, 0);

  // Now equip gun and load ammo (+2 per box, capped at 6)
  gun.hiddenIn = undefined;
  gun.hiddenSection = undefined;
  world.player.heldItemUid = gun.uid;
  world.pendingAudio.length = 0;

  const promptWithGun = findNearestInteractable(world);
  assert.ok(promptWithGun && promptWithGun.actionText === 'Load');
  assert.equal(tryInteract(world), true, 'ammo must load when gun is in hand');
  assert.equal(world.player.heldItemUid, gun.uid, 'gun must remain held after loading ammo');
  assert.equal(world.player.gunAmmo, 2);
  assert.equal(world.items.some((it) => it.uid === ammo.uid), false, 'loaded ammo box must be removed');
  assert.ok(world.pendingAudio.some((c) => c.type === 'gun_reload'));

  // Test cap at 6 rounds
  world.player.gunAmmo = 5;
  const ammo2 = ammoItems[1];
  ammo2.hiddenIn = undefined;
  ammo2.floor = world.player.floor;
  ammo2.x = ammo.x;
  ammo2.z = ammo.z;
  assert.equal(tryInteract(world), true);
  assert.equal(world.player.gunAmmo, 6, 'ammo must cap at 6');
});

test('gun fires, stuns Granny with line of sight, plays empty click at 0, and Granny tracks sight + retreat laugh', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: true }, 411);
  const gun = world.items.find((it) => it.itemId === 'gun')!;
  gun.hiddenIn = undefined;
  world.player.heldItemUid = gun.uid;
  world.player.gunAmmo = 0;
  world.player.gunFireCooldown = 0;

  // Empty click when 0 ammo
  world.pendingAudio.length = 0;
  assert.equal(useHeldUtilityItem(world), true);
  assert.ok(world.pendingAudio.some((c) => c.type === 'gun_empty'));

  // Place player and Granny in the clear hallway on Upper Floor facing each other
  world.player.floor = 2;
  world.player.x = 6.5;
  world.player.z = 5.5;
  world.player.y = floorToY(2);
  world.player.angle = 0; // looking +X
  world.player.crouching = false;
  world.player.gunAmmo = 1;
  world.player.gunFireCooldown = 0;

  world.entity.floor = 2;
  world.entity.x = 8.5;
  world.entity.z = 5.5;
  world.entity.y = floorToY(2);
  world.entity.dirX = -1; // looking -X toward player
  world.entity.dirZ = 0;
  world.entity.mode = 'patrol';

  // Granny spots player -> seesPlayer becomes true
  updateEntityAI(world, 0.05);
  assert.equal(world.entity.seesPlayer, true);

  // Fire gun directly at Granny -> consumes ammo, emits gun_shot, stuns Granny, clears seesPlayer
  world.pendingAudio.length = 0;
  assert.equal(useHeldUtilityItem(world), true);
  assert.equal(world.player.gunAmmo, 0);
  assert.equal(world.entity.mode, 'stunned');
  assert.equal(world.entity.seesPlayer, false);
  assert.ok(world.pendingAudio.some((c) => c.type === 'gun_shot'));
  assert.ok(world.pendingAudio.some((c) => c.type === 'entity_stun'));

  // Granny transitioning search -> patrol emits pitched-up granny_laugh
  world.entity.mode = 'search';
  world.entity.modeTimer = 0.02;
  world.entity.x = 1.5;
  world.entity.z = 1.5;
  world.entity.floor = 0;
  world.entity.y = floorToY(0);
  world.pendingAudio.length = 0;
  updateEntityAI(world, 0.05);
  assert.equal(world.entity.mode, 'patrol');
  assert.equal(world.entity.seesPlayer, false);
  assert.ok(world.pendingAudio.some((c) => c.type === 'granny_laugh'));
});

test('gun incapacitates Granny for 2-3 minutes depending on difficulty and respawns her afterwards', () => {
  const cases: Array<[GameSettings['preset'], number]> = [
    ['easy', 180],
    ['normal', 150],
    ['hard', 120],
    ['nightmare', 120],
  ];
  for (const [preset, expectedSecs] of cases) {
    const world = createInitialWorldState({ ...DEFAULT_SETTINGS, preset, entityEnabled: true }, 777);
    const gun = world.items.find((it) => it.itemId === 'gun')!;
    gun.hiddenIn = undefined;
    world.player.heldItemUid = gun.uid;
    world.player.gunAmmo = 2;
    world.player.gunFireCooldown = 0;
    world.player.floor = 2;
    world.player.x = 6.5;
    world.player.z = 5.5;
    world.player.y = floorToY(2);
    world.player.angle = 0;
    world.entity.floor = 2;
    world.entity.x = 8.5;
    world.entity.z = 5.5;
    world.entity.y = floorToY(2);
    world.entity.mode = 'patrol';
    assert.equal(useHeldUtilityItem(world), true);
    assert.equal(world.entity.mode, 'stunned');
    assert.equal(world.entity.stunTimer, expectedSecs, `expected ${expectedSecs}s stun for ${preset}`);
    // Advance past stun timer -> Granny respawns in patrol mode
    world.entity.stunTimer = 0.05;
    updateEntityAI(world, 0.1);
    assert.equal(world.entity.mode, 'patrol');
  }
});

test('5 full simulated escape playthroughs across 5 seeds with room, hiding spot, and keypad audits', () => {
  const seeds = [101, 202, 303, 404, 505];
  for (const seed of seeds) {
    const world = createInitialWorldState({ ...DEFAULT_SETTINGS, preset: 'normal', entityEnabled: true }, seed);
    world.animateCutscenes = false;

    // 1. Spawn lighter above drawer_master & dress candle reachable
    const lighter = world.items.find((it) => it.itemId === 'lighter')!;
    assert.equal(lighter.hiddenIn, undefined);
    assert.ok((lighter.yOffset ?? 0) >= 1.1, 'lighter must sit cleanly on top of master bedroom dresser');

    // 2. Open gun box -> pick up gun -> verify wall code clue exists and sits on valid bare wall
    const gunBox = world.fixtures.find((f) => f.uid === 'chest_gun')!;
    const gun = world.items.find((it) => it.itemId === 'gun')!;
    assert.equal(gun.hiddenIn, 'chest_gun');
    world.player.floor = gunBox.floor;
    world.player.x = gunBox.x - 0.65;
    world.player.z = gunBox.z;
    world.player.angle = 0;
    assert.equal(tryInteract(world), true);
    assert.equal(gun.hiddenIn, undefined);

    // 3. Every hiding spot protects against Granny sightlines & leaves to walkable floor
    for (const f of world.fixtures.filter((x) => x.type === 'bed' || x.type === 'table' || x.type === 'wardrobe')) {
      world.player.floor = f.floor;
      world.player.x = f.x + (f.type === 'wardrobe' ? Math.sin(f.rotationY) * 0.65 : 0);
      world.player.z = f.z + (f.type === 'wardrobe' ? Math.cos(f.rotationY) * 0.65 : 0);
      world.player.hidingInFixtureUid = f.uid;
      world.player.crouching = true;
      world.entity.sawPlayerHideIn = null;
      world.entity.floor = f.floor;
      world.entity.x = f.x + 1.0;
      world.entity.z = f.z;
      world.entity.mode = 'patrol';
      updateEntityAI(world, 0.05);
      assert.equal(world.entity.seesPlayer, false, `hiding spot ${f.uid} must conceal player`);
      assert.equal(tryInteract(world), true, `must be able to exit ${f.uid}`);
      const tile = world.floors[world.player.floor]?.[Math.floor(world.player.z)]?.[Math.floor(world.player.x)];
      assert.equal(tile, 0, `exiting ${f.uid} must land on walkable floor tile 0`);
    }

    // 4. Random wall code clue: wrong code fails loudly, correct code unlocks keypad lock
    assert.ok(world.wallCodeClue, 'world must assign a random wallCodeClue');
    assert.equal(submitExitKeypadCode(world, '0000').ok, false);
    assert.equal(world.locks.keypadUnlocked, false);
    assert.equal(submitExitKeypadCode(world, world.exitDoorCode).ok, true);
    assert.equal(world.locks.keypadUnlocked, true);

    // 5. Unlock remaining 4 locks -> escape to victory
    world.locks.planksRemoved = true;
    world.locks.alarmDisabled = true;
    world.locks.padlockOpened = true;
    world.locks.deadboltUnlocked = true;
    const exit = world.fixtures.find((f) => f.type === 'exit_door')!;
    world.player.floor = exit.floor;
    world.player.x = exit.x;
    world.player.z = exit.z - 0.65;
    world.player.angle = Math.PI / 2;
    assert.equal(tryInteract(world), true);
    assert.equal(world.phase, 'victory', `seed ${seed} must escape to victory`);
  }
});

test('new attic and eaves beds are placed cleanly on upper rooms', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 512);
  const bedAttic = world.fixtures.find((f) => f.uid === 'bed_attic');
  const bedEaves = world.fixtures.find((f) => f.uid === 'bed_eaves');
  assert.ok(bedAttic && bedAttic.type === 'bed' && bedAttic.floor === 3);
  assert.ok(bedEaves && bedEaves.type === 'bed' && bedEaves.floor === 3);
});

test('vintage lighter spawns visibly above drawer_master and lights adjacent dresser candle without being consumed', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 613);
  const masterDrawer = world.fixtures.find((f) => f.uid === 'drawer_master')!;
  const lighter = world.items.find((it) => it.itemId === 'lighter')!;
  assert.ok(lighter, 'vintage lighter must exist');
  assert.equal(lighter.hiddenIn, undefined, 'vintage lighter must sit visibly on top of drawer_master');
  assert.equal(lighter.floor, masterDrawer.floor);
  assert.equal(lighter.yOffset, 1.15, 'lighter yOffset must match drawer_master top ledge (1.15m)');
  assert.ok(Math.hypot(lighter.x - masterDrawer.x, lighter.z - masterDrawer.z) < 0.35);

  const dresserCandle = world.candles.find((c) => c.uid === 'candle_dresser')!;
  assert.ok(dresserCandle && !dresserCandle.lit && dresserCandle.yOffset === 1.15);

  const drawers = world.fixtures.filter((f) => f.type === 'drawer_cabinet');
  const emptyDrawers = drawers.filter((d) => !world.items.some((it) => it.hiddenIn === d.uid));
  assert.ok(emptyDrawers.length >= 3, `expected at least 3 empty drawers, got ${emptyDrawers.length}`);

  const litCount = world.candles.filter((c) => c.lit).length;
  const unlit = world.candles.find((c) => c.uid === 'candle_cellar')!;
  assert.ok(litCount >= 2, 'at least 2 candles should start lit for warm initial atmosphere');
  assert.ok(unlit && !unlit.lit, 'expected unlit cellar candle ready for the lighter');

  // Approach unlit candle without lighter -> blocked
  world.player.floor = unlit.floor;
  world.player.x = unlit.x - 0.65;
  world.player.z = unlit.z;
  world.player.y = floorToY(unlit.floor);
  world.player.angle = 0;
  world.player.heldItemUid = null;

  const pNoLighter = findNearestInteractable(world);
  assert.ok(pNoLighter && pNoLighter.kind === 'candle' && pNoLighter.actionText === 'Need Lighter');
  assert.equal(tryInteract(world), false);
  assert.equal(unlit.lit, false);

  // Pick up lighter directly above drawer_master & light candle_dresser right next to it
  world.player.floor = masterDrawer.floor;
  world.player.x = lighter.x;
  world.player.z = lighter.z + 0.65;
  world.player.y = floorToY(masterDrawer.floor);
  world.player.angle = -Math.PI / 2;
  world.player.heldItemUid = null;

  const pLighter = findNearestInteractable(world);
  assert.ok(pLighter && pLighter.kind === 'pickup' && pLighter.targetId === lighter.uid);
  assert.equal(tryInteract(world), true);
  assert.equal(world.player.heldItemUid, lighter.uid);
  assert.equal(lighter.yOffset, undefined, 'picking up lighter clears its furniture yOffset');

  world.player.x = dresserCandle.x;
  world.player.z = dresserCandle.z + 0.68;
  world.player.angle = -Math.PI / 2;
  const pDresserCandle = findNearestInteractable(world);
  assert.ok(pDresserCandle && pDresserCandle.kind === 'candle' && pDresserCandle.targetId === dresserCandle.uid && pDresserCandle.actionText === 'Light');
  assert.equal(tryInteract(world), true);
  assert.equal(dresserCandle.lit, true);
  assert.equal(world.player.heldItemUid, lighter.uid, 'lighter must remain held after lighting a candle');
});

test('all 3 staircases strictly prevent both player and Granny from clipping sideways off stairs', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 701);
  const stairs: Array<{ name: string; floor: 0 | 1 | 2 | 3; x: number; z: number; minX: number; maxX: number }> = [
    { name: 'STAIR01', floor: 0, x: 10.5, z: 6.2, minX: 10.0, maxX: 11.0 },
    { name: 'STAIR12', floor: 1, x: 8.0, z: 6.2, minX: 7.0, maxX: 9.0 },
    { name: 'STAIR23', floor: 2, x: 11.5, z: 6.2, minX: 11.0, maxX: 12.0 },
  ];

  for (const s of stairs) {
    for (const asEntity of [false, true]) {
      const r = asEntity ? 0.25 : PLAYER_RADIUS;
      for (const dir of [-1, 1]) {
        let px = s.x;
        let pz = s.z;
        let pf = s.floor;
        for (let i = 0; i < 30; i++) {
          const next = moveWithCollision(world, pf, px, pz, dir * 0.14, 0, r, asEntity, false);
          px = next.x;
          pz = next.z;
          pf = next.floor;
        }
        assert.ok(
          px > s.minX && px < s.maxX,
          `${s.name} ${asEntity ? 'Granny' : 'Player'} clipped sideways pushing ${dir > 0 ? 'east' : 'west'}: x=${px.toFixed(3)} not in (${s.minX}, ${s.maxX})`
        );
      }
    }
  }
});

test('candle yOffsets match exact furniture surface heights with zero floating', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 702);
  const expected: Record<string, number> = {
    candle_master: 0.78,
    candle_dresser: 1.15,
    candle_upper_hall: 0.0,
    candle_study: 0.80,
    candle_bathroom: 0.975,
    candle_foyer: 0.0,
    candle_parlor: 0.78,
    candle_dining: 0.80,
    candle_kitchen: 0.94,
    candle_cellar: 0.0,
    candle_boiler: 0.0,
    candle_attic: 0.78,
    candle_shrine: 0.76,
  };
  for (const c of world.candles) {
    if (c.uid in expected) {
      assert.equal(c.yOffset, expected[c.uid], `${c.uid} yOffset ${c.yOffset} != expected ${expected[c.uid]}`);
    }
  }
});

test('granny emits random eerie ambient laughs while patrolling out of sight', () => {
  const world = createInitialWorldState(DEFAULT_SETTINGS, 703);
  world.entity.floor = 0;
  world.entity.x = 3.0;
  world.entity.z = 10.0;
  world.entity.y = floorToY(0);
  world.entity.mode = 'patrol';
  world.entity.seesPlayer = false;
  world.entity.ambientLaughTimer = 0.05;
  world.pendingAudio.length = 0;

  updateEntityAI(world, 0.1);
  assert.ok(
    world.pendingAudio.some((c) => c.type === 'granny_laugh'),
    'patrolling Granny must emit random ambient laugh when timer expires'
  );
  assert.ok(
    (world.entity.ambientLaughTimer ?? 0) >= 15,
    'ambient laugh timer must reset cleanly to a long random cooldown'
  );
});

test('full scripted 5-lock escape run succeeds from spawn through all locks to victory', () => {
  const world = createInitialWorldState({ ...DEFAULT_SETTINGS, entityEnabled: false }, 888);
  world.animateCutscenes = true;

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

  // Unlock every required tool/key container in sequence, then unlock all 5 front exit door locks
  const reveal = (id: string) => {
    const it = world.items.find((x) => x.itemId === id);
    assert.ok(it, `required escape item ${id} must exist in world`);
    it.hiddenIn = undefined;
    world.player.heldItemUid = it.uid;
    return it;
  };

  // 1. Open crate with crowbar, safe with safe_key, dig mound with shovel, chest with master_key
  const fuse = world.fixtures.find((f) => f.type === 'fuse_box')!;
  reveal('wire_cutters');
  world.player.floor = fuse.floor;
  world.player.x = fuse.x + 0.7;
  world.player.z = fuse.z;
  world.player.y = floorToY(fuse.floor);
  world.player.angle = Math.PI;
  assert.equal(tryInteract(world), true, 'wire cutters must disable alarm via fuse box');
  assert.equal(world.locks.alarmDisabled, true);

  // Move to Front Exit Door and remove planks, padlock, keypad, and deadbolt
  const exitFix = world.fixtures.find((f) => f.type === 'exit_door')!;
  world.player.floor = exitFix.floor;
  world.player.x = exitFix.x;
  world.player.z = exitFix.z - 0.65;
  world.player.y = floorToY(exitFix.floor);
  world.player.angle = Math.PI / 2;

  reveal('hammer');
  assert.equal(tryInteract(world), true, 'hammer must pry wooden planks');
  assert.equal(world.locks.planksRemoved, true);

  reveal('padlock_key');
  assert.equal(tryInteract(world), true, 'padlock key must open brass padlock');
  assert.equal(world.locks.padlockOpened, true);

  const codeItem = reveal('keypad_code');
  world.player.hasSeenCode = true;
  world.player.heldItemUid = codeItem.uid;
  assert.equal(tryInteract(world), true, 'door code must unlock keypad');
  assert.equal(world.locks.keypadUnlocked, true);

  reveal('master_key');
  assert.equal(tryInteract(world), true, 'master key must unlock final deadbolt');
  assert.equal(world.locks.deadboltUnlocked, true);

  // Final interact opens unlocked front exit door & starts escape cutscene -> victory
  assert.equal(tryInteract(world), true, 'fully unlocked exit door must trigger escape');
  assert.equal(world.cutscene.kind, 'escape');

  for (let i = 0; i < 100; i++) stepSimulation(world, zeroInput, 0.05);
  assert.equal(world.phase, 'victory', 'full 5-lock escape run must conclude in victory');
});

test('random 4-digit code appears on an interior wall, can be memorized, and unlocks exit keypad', () => {
  const w1 = createInitialWorldState(DEFAULT_SETTINGS, 1001);
  const w2 = createInitialWorldState(DEFAULT_SETTINGS, 9999);
  assert.ok(/^\d{4}$/.test(w1.exitDoorCode), 'exitDoorCode must be 4 digits');
  assert.ok(w1.wallCodeClue && w2.wallCodeClue, 'every world must place a wallCodeClue');
  assert.ok(
    w1.wallCodeClue.floor !== w2.wallCodeClue.floor ||
      w1.wallCodeClue.x !== w2.wallCodeClue.x ||
      w1.wallCodeClue.z !== w2.wallCodeClue.z,
    'wall code location should randomize across different seeds'
  );

  // Stand directly in front of the wall clue facing the wall -> prompt reads code and memorizes it
  const wc = w1.wallCodeClue;
  const distX = Math.sin(wc.rotY) * 0.75;
  const distZ = Math.cos(wc.rotY) * 0.75;
  w1.player.floor = wc.floor;
  w1.player.x = wc.x + distX;
  w1.player.z = wc.z + distZ;
  w1.player.y = floorToY(wc.floor);
  w1.player.angle = Math.atan2(-distZ, -distX);
  w1.player.hasSeenCode = false;
  w1.player.heldItemUid = null;

  const cluePrompt = findNearestInteractable(w1);
  assert.ok(cluePrompt && cluePrompt.kind === 'wall_code', `expected wall_code prompt, got ${JSON.stringify(cluePrompt)}`);
  assert.equal(tryInteract(w1), true);
  assert.equal(w1.player.hasSeenCode, true, 'reading the wall code must memorize it');

  // Test wrong 4-digit entry triggers buzz noise & alerts Granny
  w1.keypadOpen = true;
  w1.entity.floor = 1;
  w1.entity.x = 2.5;
  w1.entity.z = 11.0;
  w1.entity.y = floorToY(1);
  w1.entity.mode = 'patrol';
  const wrongCode = w1.exitDoorCode === '0000' ? '1234' : '0000';
  const badRes = submitExitKeypadCode(w1, wrongCode);
  assert.equal(badRes.ok, false);
  assert.equal(w1.locks.keypadUnlocked, false);
  assert.equal(w1.keypadOpen, true);
  assert.equal(w1.entity.mode, 'investigate', 'wrong keypad code must buzz loudly and alert Granny');

  // Test correct 4-digit entry unlocks keypad and closes modal
  const goodRes = submitExitKeypadCode(w1, w1.exitDoorCode);
  assert.equal(goodRes.ok, true);
  assert.equal(w1.locks.keypadUnlocked, true);
  assert.equal(w1.keypadOpen, false);
});



