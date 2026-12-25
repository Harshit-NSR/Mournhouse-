export type GamePhase =
  | 'loading'
  | 'title'
  | 'playing'
  | 'paused'
  | 'caught'
  | 'victory'
  | 'gameover';

export type DifficultyPreset =
  | 'ghost'
  | 'easy'
  | 'normal'
  | 'hard'
  | 'nightmare'
  | 'custom';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DarknessLevel = 'bright' | 'moody' | 'pitch';

export interface GameSettings {
  preset: DifficultyPreset;
  entityEnabled: boolean;
  entitySpeed: number; // 0.65 .. 1.45
  hearingMultiplier: number; // 0.5 .. 1.6
  visionRange: number; // 4.5 .. 10.5
  maxDays: number; // 1, 3, 5, or 99 (unlimited)
  darkness: DarknessLevel;
  creakingFloors: boolean;
  batteryDrain: boolean;
  graphicsQuality: GraphicsQuality;
  masterVolume: number; // 0 .. 1
  muted: boolean;
  touchControlsMode: 'auto' | 'always' | 'off';
  lookSensitivity: number; // 0.5 .. 2.0
  showFps: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, { dprCap: number; shadows: boolean; label: string; hint: string }> = {
  low: { dprCap: 0.95, shadows: false, label: 'Low', hint: 'Fastest FPS · Smooth mobile play' },
  medium: { dprCap: 1.35, shadows: false, label: 'Medium', hint: 'Sharp HD textures · High FPS' },
  high: { dprCap: 2.0, shadows: true, label: 'High', hint: 'Crisp PBR, dynamic shadows & reflections' },
};

export const DIFFICULTY_PRESETS: Record<
  Exclude<DifficultyPreset, 'custom'>,
  Omit<GameSettings, 'graphicsQuality' | 'masterVolume' | 'muted' | 'touchControlsMode' | 'lookSensitivity' | 'showFps'>
> = {
  ghost: {
    preset: 'ghost',
    entityEnabled: false,
    entitySpeed: 0.7,
    hearingMultiplier: 0.5,
    visionRange: 5,
    maxDays: 99,
    darkness: 'bright',
    creakingFloors: false,
    batteryDrain: false,
  },
  easy: {
    preset: 'easy',
    entityEnabled: true,
    entitySpeed: 0.68,
    hearingMultiplier: 0.68,
    visionRange: 4.6,
    maxDays: 5,
    darkness: 'bright',
    creakingFloors: false,
    batteryDrain: false,
  },
  normal: {
    preset: 'normal',
    entityEnabled: true,
    entitySpeed: 0.84,
    hearingMultiplier: 0.9,
    visionRange: 5.2,
    maxDays: 5,
    darkness: 'moody',
    creakingFloors: true,
    batteryDrain: false,
  },
  hard: {
    preset: 'hard',
    entityEnabled: true,
    entitySpeed: 1.05,
    hearingMultiplier: 1.15,
    visionRange: 6.6,
    maxDays: 3,
    darkness: 'moody',
    creakingFloors: true,
    batteryDrain: false,
  },
  nightmare: {
    preset: 'nightmare',
    entityEnabled: true,
    entitySpeed: 1.24,
    hearingMultiplier: 1.38,
    visionRange: 8.0,
    maxDays: 1,
    darkness: 'pitch',
    creakingFloors: true,
    batteryDrain: false,
  },
};

export const DEFAULT_SETTINGS: GameSettings = {
  ...DIFFICULTY_PRESETS.normal,
  graphicsQuality: 'medium',
  masterVolume: 0.75,
  muted: false,
  touchControlsMode: 'always',
  lookSensitivity: 1.0,
  showFps: false,
};

export type FloorIndex = 0 | 1 | 2 | 3;

export type TileType =
  | 0  // Walkable floor
  | 1  // Peeling green damask wallpaper (Foyer/Halls/Gallery)
  | 2  // Dark walnut/mahogany wainscoting & paneling (Study/Dining/Parlor)
  | 3  // Cracked aged plaster & tile (Kitchen/Bathroom)
  | 4  // Damp cellar stone (Cellar/Pantry)
  | 5  // Attic aged timber (Attic Wing)
  | 6  // Front Exit Door (Ground Floor south wall)
  | 7  // Weathered paneled interior door
  | 8  // Bedroom muted floral wallpaper
  | 9  // Bookshelf wall (Study — interactive secret passage if door entry exists)
  | 10 // Atrium open cutout / balcony void (see between floors, blocked with railing)
  | 11 // Walkable staircase ramp linking adjacent floors (0↔1 or 1↔2)
  | 12 // Reinforced plank cellar door wall accent (visual)
  | 13; // Low crouch-only crawlspace passage (blocks standing player & Granny!)

export type RoomId =
  // Ground floor (0)
  | 'foyer'
  | 'clock_hall'
  | 'parlor'
  | 'music'
  | 'boiler'
  | 'workshop'
  | 'scullery'
  | 'dining'
  | 'kitchen'
  | 'pantry'
  | 'cellar'
  | 'sunroom'
  | 'coat_closet'
  | 'courtyard'
  | 'hall_down'
  // Upper floor (1)
  | 'master'
  | 'sewing'
  | 'nursery'
  | 'balcony'
  | 'study'
  | 'archive'
  | 'bathroom'
  | 'washroom'
  | 'dressing'
  | 'gallery'
  // Attic floor (2)
  | 'attic_storage'
  | 'attic_beams'
  | 'eaves'
  | 'owl_loft'
  | 'shrine'
  | 'water_tank'
  | 'clockwork_loft';

export interface RoomDef {
  id: RoomId;
  floor: FloorIndex;
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  floorTheme: 'wood' | 'carpet' | 'tile' | 'stone' | 'dirt';
}

export type ItemId =
  | 'hammer'
  | 'shovel'
  | 'crowbar'
  | 'wire_cutters'
  | 'safe_key'
  | 'padlock_key'
  | 'master_key'
  | 'keypad_code'
  | 'glass_bottle'
  | 'ward_flare'
  | 'battery'
  | 'gun'
  | 'ammo'
  | 'lighter';

export interface ItemMeta {
  id: ItemId;
  name: string;
  shortRole: string;
  color: string;
  accent: string;
  isKeyEscape: boolean;
  loudOnUse: boolean;
}

export const ITEM_CATALOG: Record<ItemId, ItemMeta> = {
  hammer: {
    id: 'hammer',
    name: 'Claw Hammer',
    shortRole: 'Pries door planks & attic crate',
    color: '#8e6240',
    accent: '#a9b3bf',
    isKeyEscape: true,
    loudOnUse: true,
  },
  shovel: {
    id: 'shovel',
    name: 'Rusty Shovel',
    shortRole: 'Digs marked earth in the backyard',
    color: '#6b4d32',
    accent: '#7a8088',
    isKeyEscape: true,
    loudOnUse: true,
  },
  crowbar: {
    id: 'crowbar',
    name: 'Iron Crowbar',
    shortRole: 'Breaks open cellar workshop chest',
    color: '#6e7682',
    accent: '#b43e42',
    isKeyEscape: true,
    loudOnUse: true,
  },
  wire_cutters: {
    id: 'wire_cutters',
    name: 'Wire Cutters',
    shortRole: 'Cuts red cable at parlor fuse box',
    color: '#b4483a',
    accent: '#b4bcc6',
    isKeyEscape: true,
    loudOnUse: false,
  },
  safe_key: {
    id: 'safe_key',
    name: 'Iron Safe Key',
    shortRole: 'Unlocks the upstairs study safe',
    color: '#a89f90',
    accent: '#d6c6a8',
    isKeyEscape: true,
    loudOnUse: false,
  },
  padlock_key: {
    id: 'padlock_key',
    name: 'Brass Padlock Key',
    shortRole: 'Opens the front door brass padlock',
    color: '#c89e4b',
    accent: '#f0d28b',
    isKeyEscape: true,
    loudOnUse: false,
  },
  master_key: {
    id: 'master_key',
    name: 'Silver Master Key',
    shortRole: 'Turns the final front door deadbolt',
    color: '#cdd6e0',
    accent: '#f3f7fa',
    isKeyEscape: true,
    loudOnUse: false,
  },
  keypad_code: {
    id: 'keypad_code',
    name: 'Door Code Note',
    shortRole: '4-digit code for front door keypad',
    color: '#dfd2b8',
    accent: '#6b533b',
    isKeyEscape: true,
    loudOnUse: false,
  },
  glass_bottle: {
    id: 'glass_bottle',
    name: 'Glass Bottle',
    shortRole: 'Throw to shatter & lure her away',
    color: '#6b8d7e',
    accent: '#b2d4c5',
    isKeyEscape: false,
    loudOnUse: true,
  },
  ward_flare: {
    id: 'ward_flare',
    name: 'Salt Flare',
    shortRole: 'Use [R] to blind & stun her',
    color: '#d6a45b',
    accent: '#f7e5b4',
    isKeyEscape: false,
    loudOnUse: true,
  },
  battery: {
    id: 'battery',
    name: 'Dry Cell Battery',
    shortRole: 'Use [R] to recharge flashlight',
    color: '#4e5f70',
    accent: '#d9a441',
    isKeyEscape: false,
    loudOnUse: false,
  },
  gun: {
    id: 'gun',
    name: 'Antique Revolver',
    shortRole: 'Load drawer ammo in hand · [R] to shoot',
    color: '#42474e',
    accent: '#8a5a36',
    isKeyEscape: false,
    loudOnUse: true,
  },
  ammo: {
    id: 'ammo',
    name: 'Revolver Ammo',
    shortRole: 'Loads into revolver only while gun is in hand',
    color: '#b88b3a',
    accent: '#d8b46a',
    isKeyEscape: false,
    loudOnUse: false,
  },
  lighter: {
    id: 'lighter',
    name: 'Vintage Lighter',
    shortRole: 'Light candles around the mansion',
    color: '#b48d46',
    accent: '#ffb357',
    isKeyEscape: false,
    loudOnUse: false,
  },
};

export interface WorldItem {
  uid: string;
  itemId: ItemId;
  floor: FloorIndex;
  x: number;
  z: number;
  hiddenIn?: string;
  hiddenSection?: 0 | 1 | 2;
  yOffset?: number;
  roomId: RoomId;
  bobSeed: number;
}

export type FixtureType =
  | 'wardrobe'
  | 'bed'
  | 'table'
  | 'drawer_cabinet'
  | 'dig_spot'
  | 'safe'
  | 'fuse_box'
  | 'crate'
  | 'chest'
  | 'exit_door';

export interface WorldFixture {
  uid: string;
  type: FixtureType;
  label: string;
  floor: FloorIndex;
  x: number;
  z: number;
  rotationY: number;
  opened: boolean;
  sectionsOpened?: [boolean, boolean, boolean];
  roomId: RoomId;
}

export interface DoorState {
  key: string; // "f:x,z"
  floor: FloorIndex;
  x: number;
  z: number;
  open: boolean;
  orientation: 'h' | 'v';
  openAmount: number;
  isSecretBookcase?: boolean;
  isCellarDoor?: boolean;
}

export interface NoiseTrap {
  uid: string;
  floor: FloorIndex;
  x: number;
  z: number;
  triggered: boolean;
  label: string;
  radius: number;
}

export interface WallSconce {
  floor: FloorIndex;
  x: number;
  z: number;
  intensity: number;
  phase: number;
  color: 'amber' | 'cold';
}

export interface NoiseEvent {
  floor: FloorIndex;
  x: number;
  z: number;
  radius: number;
  age: number;
  source: string;
}

export interface LockStatus {
  planksRemoved: boolean;
  alarmDisabled: boolean;
  padlockOpened: boolean;
  keypadUnlocked: boolean;
  deadboltUnlocked: boolean;
}

export interface WallCodeClue {
  floor: FloorIndex;
  x: number;
  z: number;
  rotY: number;
  roomId: RoomId;
}

export type EntityMode =
  | 'disabled'
  | 'patrol'
  | 'investigate'
  | 'telegraph'
  | 'chase'
  | 'search'
  | 'stunned';

export interface GridNode {
  floor: FloorIndex;
  x: number;
  z: number;
}

export interface EntityState {
  floor: FloorIndex;
  x: number;
  z: number;
  y: number;
  dirX: number;
  dirZ: number;
  mode: EntityMode;
  targetFloor: FloorIndex;
  targetX: number;
  targetZ: number;
  waypointIndex: number;
  path: GridNode[];
  repathTimer: number;
  modeTimer: number;
  telegraphTimer: number;
  stunTimer: number;
  sawPlayerHideIn: string | null;
  footstepTimer: number;
  stepCount: number;
  distToPlayer: number;
  alertness: number;
  seesPlayer: boolean;
  ambientLaughTimer?: number;
}

export interface PlayerState {
  floor: FloorIndex;
  x: number;
  z: number;
  y: number; // floor elevation height in meters
  angle: number; // yaw radians (0 = +X east, PI/2 = +Z south)
  pitch: number; // vertical look radians (-0.55 .. 0.55)
  crouching: boolean;
  flashlightOn: boolean;
  battery: number;
  stamina: number;
  heldItemUid: string | null;
  gunAmmo: number;
  gunFireCooldown: number;
  gunRecoil: number;
  hidingInFixtureUid: string | null;
  bobPhase: number;
  stepDistance: number;
  noiseLevel: number;
  screenShake: number;
  hurtFlash: number;
  flareFlash: number;
  knownCode: string;
  hasSeenCode: boolean;
  discoveredRooms: RoomId[];
  currentRoom: RoomId;
  trappedTimer: number;
  trappedInUid: string | null;
}

export interface BearTrap {
  uid: string;
  floor: FloorIndex;
  x: number;
  z: number;
  armed: boolean;
  label: string;
  cooldown: number;
}

export interface CandleState {
  uid: string;
  floor: FloorIndex;
  x: number;
  z: number;
  yOffset: number;
  lit: boolean;
  label: string;
}

export interface RunStats {
  day: number;
  elapsedSeconds: number;
  itemsFound: number;
  locksOpened: number;
  timesCaught: number;
  timesHidden: number;
  flaresUsed: number;
  bottlesThrown: number;
}

export interface InputState {
  forward: number;
  strafe: number;
  turn: number;
  turnDelta: number;
  pitchDelta: number;
  sprint: boolean;
  crouchToggle: boolean;
  interactPressed: boolean;
  dropPressed: boolean;
  flashlightPressed: boolean;
  flarePressed: boolean;
}

export interface InteractionPrompt {
  kind: 'pickup' | 'fixture' | 'door' | 'exit' | 'hide' | 'unhide' | 'trap' | 'candle' | 'wall_code';
  label: string;
  sublabel: string;
  actionText: string;
  targetId: string;
  canAct: boolean;
  distance: number;
}

export type AudioCueType =
  | 'footstep_player'
  | 'footstep_creak'
  | 'footstep_entity'
  | 'door_open'
  | 'door_close'
  | 'door_slam'
  | 'pickup'
  | 'drop'
  | 'bottle_shatter'
  | 'hammer_plank'
  | 'crowbar_pry'
  | 'wire_snip'
  | 'lock_open'
  | 'keypad_beep'
  | 'hide_enter'
  | 'hide_exit'
  | 'entity_alert'
  | 'entity_stun'
  | 'entity_caught'
  | 'granny_laugh'
  | 'hit_slam'
  | 'wake_gasp'
  | 'flashlight_click'
  | 'crouch_rustle'
  | 'wood_groan'
  | 'locked_rattle'
  | 'battery_use'
  | 'cans_clatter'
  | 'bookcase_slide'
  | 'clock_tick'
  | 'drawer_open'
  | 'drawer_close'
  | 'dig_dirt'
  | 'bear_trap_snap'
  | 'bear_trap_open'
  | 'granny_heard'
  | 'gun_shot'
  | 'gun_reload'
  | 'gun_empty'
  | 'escape_win';

export interface AudioCue {
  type: AudioCueType;
  pan?: number;
  volume?: number;
}

export type CutsceneKind = 'none' | 'wake' | 'caught' | 'die' | 'escape';

export interface CutsceneState {
  kind: CutsceneKind;
  timer: number;
  duration: number;
  eyelidClose: number; // 0 = open, 1 = closed black
  hitFlash: number; // 0..1 crimson impact flash
  originX: number;
  originZ: number;
  originY: number;
  originAngle: number;
  grannyStartDist: number;
}

export interface WorldState {
  phase: GamePhase;
  settings: GameSettings;
  seed: number;
  mapWidth: number;
  mapHeight: number;
  floors: TileType[][][];
  rooms: RoomDef[];
  doors: Record<string, DoorState>;
  noiseTraps: NoiseTrap[];
  bearTraps: BearTrap[];
  candles: CandleState[];
  sconces: WallSconce[];
  creakTiles: Set<string>;
  fixtures: WorldFixture[];
  items: WorldItem[];
  locks: LockStatus;
  player: PlayerState;
  entity: EntityState;
  stats: RunStats;
  lastNoise: NoiseEvent | null;
  statusMessage: string;
  statusTimer: number;
  caughtReason: string;
  caughtTimer: number;
  pendingAudio: AudioCue[];
  exitDoorCode: string;
  wallCodeClue: WallCodeClue;
  keypadOpen: boolean;
  totalTicks: number;
  cutscene: CutsceneState;
  animateCutscenes: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  day: number;
  maxDays: number;
  floor: FloorIndex;
  roomName: string;
  currentRoom: RoomId;
  discoveredRooms: RoomId[];
  crouching: boolean;
  flashlightOn: boolean;
  battery: number;
  stamina: number;
  noiseLevel: number;
  hiding: boolean;
  hidingLabel: string;
  heldItem: ItemMeta | null;
  gunAmmo: number;
  hasSeenCode: boolean;
  exitDoorCode: string;
  locks: LockStatus;
  locksOpenedCount: number;
  entityMode: EntityMode;
  entityDist: number;
  entityAlertness: number;
  entitySeesPlayer: boolean;
  prompt: InteractionPrompt | null;
  statusMessage: string;
  elapsedSeconds: number;
  stats: RunStats;
  caughtReason: string;
  playerX: number;
  playerZ: number;
  playerAngle: number;
  cutsceneKind: CutsceneKind;
  eyelidClose: number;
  hitFlash: number;
  trapped: boolean;
  keypadOpen: boolean;
}

export function countUnlockedLocks(locks: LockStatus): number {
  let n = 0;
  if (locks.planksRemoved) n += 1;
  if (locks.alarmDisabled) n += 1;
  if (locks.padlockOpened) n += 1;
  if (locks.keypadUnlocked) n += 1;
  if (locks.deadboltUnlocked) n += 1;
  return n;
}

export function isExitFullyUnlocked(locks: LockStatus): boolean {
  return (
    locks.planksRemoved &&
    locks.alarmDisabled &&
    locks.padlockOpened &&
    locks.keypadUnlocked &&
    locks.deadboltUnlocked
  );
}

export function formatTimeClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
