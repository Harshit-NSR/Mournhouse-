import * as THREE from 'three';
import {
  ATRIUM_BOUNDS,
  ATTIC_FLOOR,
  BASEMENT_FLOOR,
  BREACHED_ROOF_BOUNDS,
  CELL_SIZE,
  COURTYARD_BOUNDS,
  EXIT_CENTER_X,
  EXIT_DOOR_Z,
  FLOOR_HEIGHT,
  GROUND_FLOOR,
  MANSION_DECOR_PROPS,
  MAP_HEIGHT,
  MAP_WIDTH,
  NUM_FLOORS,
  STAIR01_X1,
  STAIR01_X2,
  STAIR12_X1,
  STAIR12_X2,
  STAIR23_X1,
  STAIR23_X2,
  STAIR_Z_MAX,
  STAIR_Z_MIN,
  UPPER_FLOOR,
  floorToY,
  getFloorHeightAt,
  getStairElevation,
  isStair01,
  isStair12,
  isStair23,
} from './map';
import {
  DualFpHandsRig,
  ExitDoorRig,
  GovernessRig,
  createBearTrapMesh,
  createCandleMesh,
  createDecorProp,
  createDualFpHandsRig,
  createExitDoorLockOverlay,
  createExteriorEscapeBackdrop,
  createFallingCansMesh,
  createFixtureMesh,
  createGovernessModel,
  createItemMesh,
} from './models3d';
import { cloneGhostGlb, cloneSconceGlb, getPbrTexturePack } from './glbAssets';
import { DRAWER_TRAY_OFFSET, getDrawerSections } from './rules';
import { TextureBundle, buildTextureBundle } from './textures3d';
import { DarknessLevel, FloorIndex, GRAPHICS_PRESETS, GraphicsQuality, ItemId, WorldState } from './types';

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

export class MournhouseEngine3D {
  public readonly isSoftwareGl: boolean;
  private readonly isMobileGpu: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: TextureBundle;
  private readonly container: HTMLElement;

  // Hybrid cinema lighting rig: Hemisphere + Flashlight + optional PMREM env map & 2 nearest warm sconce PointLights on High
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly flashlight: THREE.SpotLight;
  private readonly flashlightSpill: THREE.SpotLight;
  private readonly flashlightBeamMat: THREE.ShaderMaterial;
  private readonly flashlightBeamMesh: THREE.Mesh;
  private readonly flashlightTarget: THREE.Object3D;
  private readonly fog: THREE.FogExp2;
  private readonly sconceLights: THREE.PointLight[] = [];
  private readonly candleLights: THREE.PointLight[] = [];
  private readonly underBedLight: THREE.PointLight;
  private readonly candleMeshes = new Map<string, { group: THREE.Group; flame: THREE.Mesh; halo: THREE.Mesh; floor: FloorIndex; x: number; y: number; z: number }>();
  private readonly _candleDistIdx: Array<{ dist: number; uid: string }> = [];
  private manorEnvMap: THREE.Texture | null = null;
  private baseHemiIntensity = 0.92;

  // Dynamic synced world objects
  private readonly doorPivots = new Map<
    string,
    {
      group: THREE.Group;
      baseRotY: number;
      basePos: THREE.Vector3;
      orientation: 'h' | 'v';
      isSecretBookcase?: boolean;
    }
  >();
  private readonly itemMeshes = new Map<string, { group: THREE.Group; itemId: ItemId }>();
  private readonly fixtureMeshes = new Map<string, THREE.Group>();
  private readonly trapMeshes = new Map<string, { group: THREE.Group; scatterProgress: number }>();
  private readonly bearTrapMeshes = new Map<string, { group: THREE.Group; snapProgress: number }>();
  private readonly hangingWires: THREE.Mesh[] = [];
  private readonly clockPendulums: THREE.Object3D[] = [];
  private dustPoints: THREE.Points | null = null;
  private exteriorBackdrop: THREE.Group | null = null;
  private renderFrameCounter = 0;

  private entityRig: GovernessRig;
  private exitDoorRig: ExitDoorRig | null = null;
  private wallCodeMesh: THREE.Mesh | null = null;
  private dualFpHandsRig: DualFpHandsRig;
  private viewModelRoot: THREE.Group;
  private currentViewItemId: ItemId | null = null;
  private currentViewMesh: THREE.Group | null = null;
  private rightHandShowAmt = 0;
  private currentQuality: GraphicsQuality = 'medium';
  private currentDarkness: DarknessLevel = 'moody';
  private hasUpgradedFullGlbScene = false;

  // Zero-GC scratch objects
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _flashPos = new THREE.Vector3();
  private readonly _beamDir = new THREE.Vector3();
  private readonly _beamFwdZ = new THREE.Vector3(0, 0, 1);
  private readonly _cutPos = new THREE.Vector3();
  private readonly _camUp = new THREE.Vector3(0, 1, 0);
  private readonly _sconceDistIdx: Array<{ dist: number; idx: number }> = [];
  private contextLost = false;
  private disposed = false;

  // Cached architecture tracking
  private archBuilt = false;
  private cachedWorld: WorldState | null = null;
  private readonly archGroup = new THREE.Group();
  private readonly dynamicGroup = new THREE.Group();
  private readonly floorArch: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  private readonly floorDyn: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  private readonly sharedArchGroup = new THREE.Group();
  private readonly sconceBulbMeshes: Array<{
    glow: THREE.Sprite | null;
    floor: FloorIndex;
    x: number;
    y: number;
    z: number;
    phase: number;
    color: 'amber' | 'cold';
    intensity: number;
  }> = [];
  private readonly onContextLostBound: (e: Event) => void;
  private readonly onContextRestoredBound: () => void;

  // Smooth camera & Granny stalking interpolation state
  private smoothCamX = 0;
  private smoothCamY = floorToY(UPPER_FLOOR) + 1.66;
  private smoothCamZ = 0;
  private smoothCamRoll = 0;
  private camSmoothInit = false;
  private smoothEntityX = 0;
  private smoothEntityY = 0;
  private smoothEntityZ = 0;
  private smoothEntityYaw = 0;
  private smoothHeadYaw = 0;
  private entitySmoothInit = false;
  private entityStepPhase = 0;
  private lastRenderSec = 0;
  private flashlightBaseIntensity = 38.0;
  private viewSwingTimer = 0;

  constructor(container: HTMLElement, quality: GraphicsQuality, darkness: DarknessLevel) {
    this.container = container;
    this.currentQuality = quality;
    this.currentDarkness = darkness;
    this.isMobileGpu =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
        /Android|webOS|iPhone|iPad|iPod|BlackBerry/i.test(navigator.userAgent));

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobileGpu,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const gl = this.renderer.getContext();
    this.isSoftwareGl = detectSoftwareGl(gl);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    // Fast PCF shadows on desktop High only; mobile GPUs stay blazing fast with crisp anisotropic PBR + IBL
    const enableShadows = quality === 'high' && !this.isSoftwareGl && !this.isMobileGpu;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.setAttribute('data-testid', 'game-canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    canvas.style.touchAction = 'none';
    canvas.tabIndex = 0;
    container.innerHTML = '';
    container.appendChild(canvas);

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060a);
    this.fog = new THREE.FogExp2(0x04060a, 0.088);
    this.scene.fog = this.fog;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    // Tight near clip plane (0.045m) prevents camera frustum corners slicing into close walls
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.045, 42);
    this.scene.add(this.camera);

    const maxAniso = this.isSoftwareGl
      ? 1
      : Math.min(this.isMobileGpu ? 4 : 8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = buildTextureBundle(maxAniso);

    // Low eerie nocturnal fill so unlit corners plunge into horror shadow while near geometry stays readable
    this.hemiLight = new THREE.HemisphereLight(0x3e5270, 0x0b0c10, 0.22);
    this.scene.add(this.hemiLight);

    // Focused directional survival-horror torch beam cutting through thick fog!
    const shadowDim = 1024;
    this.flashlight = new THREE.SpotLight(0xffe5b8, 38.0, 24.0, Math.PI / 7.2, 0.52, 1.26);
    this.flashlight.castShadow = quality === 'high' && !this.isSoftwareGl && !this.isMobileGpu;
    this.flashlight.shadow.mapSize.set(shadowDim, shadowDim);
    this.flashlight.shadow.camera.near = 0.22;
    this.flashlight.shadow.camera.far = 20;
    this.flashlight.shadow.bias = -0.00045;
    this.flashlight.shadow.normalBias = 0.025;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0.02, -0.02, -7.5);
    this.camera.add(this.flashlightTarget);
    // Positioned right ahead of the left-hand torch bezel so fingers & barrel aren't clipped
    this.flashlight.position.set(-0.15, -0.14, -0.46);
    this.flashlight.target = this.flashlightTarget;
    this.camera.add(this.flashlight);

    // Tight near-field bounce around doorway jambs & held right-hand item (never floods whole dark rooms)
    this.flashlightSpill = new THREE.SpotLight(0xdfc08e, 3.0, 7.2, Math.PI / 3.8, 0.9, 1.65);
    this.flashlightSpill.castShadow = false;
    this.flashlightSpill.position.set(-0.14, -0.13, -0.44);
    this.flashlightSpill.target = this.flashlightTarget;
    this.camera.add(this.flashlightSpill);

    // Subtle short-range warm bounce so the hands & gripped torch behind the spotlight cone stay legible
    const handFill = new THREE.PointLight(0xffdcb0, 0.24, 1.35, 2);
    handFill.castShadow = false;
    handFill.position.set(0.0, 0.04, -0.02);
    this.camera.add(handFill);

    // Dusty volumetric torch beam cone oriented from torch lens (+Z) straight toward crosshair aim!
    const beamGeo = new THREE.CylinderGeometry(0.036, 0.96, 5.2, 28, 1, true);
    beamGeo.translate(0, -2.6, 0);
    beamGeo.rotateX(-Math.PI / 2); // small bezel (vUv.y=1) at z=0, wide flare (vUv.y=0) at z=+5.2
    this.flashlightBeamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffe1a8) },
        uOpacity: { value: 0.21 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float facing = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.45);
          float axial = smoothstep(1.0, 0.93, vUv.y) * pow(smoothstep(0.0, 0.78, vUv.y), 1.35);
          float dust = 0.92 + 0.08 * sin(vUv.y * 14.0 - uTime * 0.9 + vUv.x * 12.56);
          float alpha = (0.18 + 0.82 * facing) * axial * dust * uOpacity;
          gl_FragColor = vec4(uColor * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flashlightBeamMesh = new THREE.Mesh(beamGeo, this.flashlightBeamMat);
    this.flashlightBeamMesh.position.set(-0.18, -0.15, -0.52);
    this.camera.add(this.flashlightBeamMesh);

    // Warm flickering tungsten sconce PointLights for atmospheric intersections
    const maxSconceLights = this.isMobileGpu ? 2 : 3;
    for (let i = 0; i < maxSconceLights; i++) {
      const pl = new THREE.PointLight(0xffb466, 0, 9.5, 1.45);
      pl.visible = false;
      this.scene.add(pl);
      this.sconceLights.push(pl);
    }

    // Dynamic warm flickering PointLights dedicated to lit mansion candles!
    const maxCandleLights = this.isMobileGpu ? 3 : 5;
    for (let i = 0; i < maxCandleLights; i++) {
      const cl = new THREE.PointLight(0xffb862, 0, 13.5, 1.18);
      cl.visible = false;
      this.scene.add(cl);
      this.candleLights.push(cl);
    }

    // Clear eye-adaptation bounce light activated while hiding so room & doorway remain clearly readable
    this.underBedLight = new THREE.PointLight(0xb8c8e2, 0, 14.0, 0.95);
    this.underBedLight.visible = false;
    this.scene.add(this.underBedLight);

    // Dual first-person rigged hands (synced GLB hands when loaded, sculpted procedural fallback otherwise)
    this.dualFpHandsRig = createDualFpHandsRig();
    this.camera.add(this.dualFpHandsRig.root);

    // Item mount sits inside the right rigged hand grip
    this.viewModelRoot = this.dualFpHandsRig.itemMount;

    this.floorArch.forEach((g) => this.archGroup.add(g));
    this.archGroup.add(this.sharedArchGroup);
    this.scene.add(this.archGroup);

    this.floorDyn.forEach((g) => this.dynamicGroup.add(g));
    this.scene.add(this.dynamicGroup);

    this.entityRig = createGovernessModel(this.textures);
    this.dynamicGroup.add(this.entityRig.root);

    // Zero-upload static-geometry floating dust motes!
    this.buildDustMotes();

    this.updateQualityFlags();
    this.applyDarkness(darkness);
    this.resize(w, h);
  }

  private buildManorEnvironment(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x05070b);

    // Subtle gothic reflections so dark rooms stay dark while wet wood/iron keep subtle glint
    const panelGeo = new THREE.PlaneGeometry(6, 6);
    const moonPanel = new THREE.Mesh(
      panelGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.3, 0.46), side: THREE.DoubleSide })
    );
    moonPanel.position.set(0, 8, -4);
    moonPanel.rotation.x = Math.PI / 2;
    envScene.add(moonPanel);

    const warmPanel = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.24, 0.12) })
    );
    warmPanel.position.set(7, 2.5, 4);
    envScene.add(warmPanel);

    const warmPanel2 = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.18, 0.09) })
    );
    warmPanel2.position.set(-7, 2.2, -5);
    envScene.add(warmPanel2);

    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: 0x120e0b, side: THREE.DoubleSide })
    );
    floorBounce.position.y = -4;
    floorBounce.rotation.x = -Math.PI / 2;
    envScene.add(floorBounce);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }

  private updateQualityFlags(): void {
    const useShadows = this.currentQuality === 'high' && !this.isSoftwareGl && !this.isMobileGpu;
    const useSconceLights = this.currentQuality !== 'low';
    const useEnv = this.currentQuality !== 'low';
    this.renderer.shadowMap.enabled = useShadows;
    this.flashlight.castShadow = useShadows;
    this.sconceLights.forEach((l) => {
      l.visible = useSconceLights;
      if (!useSconceLights) l.intensity = 0;
    });
    if (useEnv) {
      if (!this.manorEnvMap) this.manorEnvMap = this.buildManorEnvironment();
      this.scene.environment = this.manorEnvMap;
    } else {
      this.scene.environment = null;
    }
  }

  private buildDustMotes(): void {
    const count = this.currentQuality === 'low' ? 50 : 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 4.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.textures.dustMote,
      size: 0.095,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xeed4a6,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public refreshGlbAssets(): void {
    if (this.disposed) return;
    if (!this.entityRig.usesGlbGhost && cloneGhostGlb()) {
      const prevRoot = this.entityRig.root;
      const nextRig = createGovernessModel(this.textures);
      if (nextRig.usesGlbGhost) {
        nextRig.root.position.copy(prevRoot.position);
        nextRig.root.rotation.copy(prevRoot.rotation);
        nextRig.root.visible = prevRoot.visible;
        this.dynamicGroup.remove(prevRoot);
        this.dynamicGroup.add(nextRig.root);
        this.entityRig = nextRig;
      }
    }

    if (!this.hasUpgradedFullGlbScene && this.cachedWorld && getPbrTexturePack().peelingWall) {
      this.hasUpgradedFullGlbScene = true;
      this.syncWorld(this.cachedWorld);
    }
  }

  public applyQuality(quality: GraphicsQuality): void {
    const changed = quality !== this.currentQuality;
    this.currentQuality = quality;
    this.updateQualityFlags();
    this.resize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
    if (changed && this.cachedWorld) {
      this.syncWorld(this.cachedWorld);
    }
  }

  public applyDarkness(darkness: DarknessLevel): void {
    this.currentDarkness = darkness;
    const lowBonus = this.currentQuality === 'low' ? 0.14 : 0;
    if (darkness === 'bright') {
      this.baseHemiIntensity = 0.90 + lowBonus;
      this.flashlightBaseIntensity = 42.0;
      this.fog.density = 0.036;
      this.fog.color.setHex(0x121824);
      this.scene.background = new THREE.Color(0x121824);
      this.renderer.toneMappingExposure = 1.38;
    } else if (darkness === 'pitch') {
      this.baseHemiIntensity = 0.28 + lowBonus;
      this.flashlightBaseIntensity = 44.0;
      this.fog.density = 0.072;
      this.fog.color.setHex(0x06080d);
      this.scene.background = new THREE.Color(0x06080d);
      this.renderer.toneMappingExposure = 1.14;
    } else {
      // Balanced moody horror: clearly readable 4K PBR details & rooms while preserving dramatic torch shadows
      this.baseHemiIntensity = 0.56 + lowBonus;
      this.flashlightBaseIntensity = 46.0;
      this.fog.density = 0.056;
      this.fog.color.setHex(0x0c1118);
      this.scene.background = new THREE.Color(0x0c1118);
      this.renderer.toneMappingExposure = 1.28;
    }
    this.hemiLight.intensity = this.baseHemiIntensity;
  }

  public getRenderStats() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
      dpr: this.renderer.getPixelRatio(),
    };
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const preset = GRAPHICS_PRESETS[this.currentQuality];
    // Balanced DPR caps keep mobile GPUs silky high-FPS while desktop stays razor sharp
    const dprCap = this.isSoftwareGl
      ? 0.85
      : this.currentQuality === 'low'
      ? 0.9
      : this.currentQuality === 'medium'
      ? this.isMobileGpu
        ? 1.18
        : 1.5
      : this.isMobileGpu
      ? 1.42
      : Math.min(2.0, preset.dprCap);
    const dpr = Math.max(this.isSoftwareGl ? 0.75 : 0.85, Math.min(dprCap, window.devicePixelRatio || 1));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public syncWorld(world: WorldState): void {
    this.cachedWorld = world;
    this.floorArch.forEach((g) => g.clear());
    this.sharedArchGroup.clear();
    this.floorDyn.forEach((g) => g.clear());
    this.doorPivots.clear();
    this.itemMeshes.clear();
    this.fixtureMeshes.clear();
    this.trapMeshes.clear();
    this.bearTrapMeshes.clear();
    this.candleMeshes.clear();
    this.hangingWires.length = 0;
    this.sconceBulbMeshes.length = 0;
    this.clockPendulums.length = 0;

    this.buildMansionArchitecture(world);
    this.buildFixtures(world);
    this.buildItems(world);
    this.buildNoiseTraps(world);
    this.buildBearTraps(world);
    this.buildCandles(world);
    this.buildWallCodeClue(world);
    this.exteriorBackdrop = createExteriorEscapeBackdrop(CELL_SIZE, EXIT_CENTER_X * CELL_SIZE, MAP_HEIGHT);
    this.floorArch[GROUND_FLOOR].add(this.exteriorBackdrop);
    this.applyDarkness(world.settings.darkness);

    this.smoothCamX = world.player.x * CELL_SIZE;
    this.smoothCamY = world.player.y + (world.player.crouching ? 0.88 : 1.66);
    this.smoothCamZ = world.player.z * CELL_SIZE;
    this.smoothCamRoll = 0;
    this.camSmoothInit = true;
    this.entitySmoothInit = false;
    this.archBuilt = true;
  }

  private wallMaterial(tile: number): THREE.Material {
    const usePbr = this.currentQuality !== 'low';
    const pbr = getPbrTexturePack();
    const mk = (
      map: THREE.Texture,
      normalMap: THREE.Texture | null,
      roughnessMap: THREE.Texture | null,
      normalScale = 1.45,
      roughness = 1.0,
      color?: number
    ) =>
      usePbr
        ? new THREE.MeshStandardMaterial({
            map,
            ...(color !== undefined ? { color } : {}),
            normalMap,
            normalScale: new THREE.Vector2(normalScale, normalScale),
            roughnessMap,
            roughness: roughnessMap ? 1.0 : roughness,
            envMapIntensity: 0.24,
          })
        : new THREE.MeshLambertMaterial({ map, ...(color !== undefined ? { color } : {}) });
    switch (tile) {
      case 2:
        return mk(
          this.textures.mahogany,
          this.textures.mahoganyNormal,
          this.textures.mahoganyRoughness,
          1.45,
          0.86
        );
      case 3:
        return mk(
          pbr.peelingWall?.color ?? this.textures.plasterWall,
          pbr.peelingWall?.normal ?? this.textures.plasterNormal,
          pbr.peelingWall?.roughness ?? this.textures.plasterRoughness,
          1.55,
          0.92,
          pbr.peelingWall ? 0x6f7774 : undefined
        );
      case 4:
        return mk(
          this.textures.stoneWall,
          this.textures.stoneNormal,
          this.textures.stoneRoughness,
          1.75,
          0.95
        );
      case 5:
        return mk(
          pbr.oldBoards?.color ?? pbr.planks?.color ?? this.textures.atticWood,
          pbr.oldBoards?.normal ?? pbr.planks?.normal ?? this.textures.atticNormal,
          pbr.oldBoards?.roughness ?? pbr.planks?.roughness ?? this.textures.atticRoughness,
          1.5,
          0.94,
          pbr.oldBoards ? 0x7c7266 : pbr.planks ? 0x6f5d4c : undefined
        );
      case 6:
        return mk(
          pbr.seamlessWood?.color ?? this.textures.frontDoorWood,
          pbr.seamlessWood?.normal ?? this.textures.doorNormal,
          pbr.seamlessWood?.roughness ?? this.textures.doorRoughness,
          1.25,
          0.82,
          pbr.seamlessWood ? 0x5d4736 : undefined
        );
      case 8:
        return mk(
          pbr.peelingWall?.color ?? this.textures.floralWall,
          pbr.peelingWall?.normal ?? this.textures.floralNormal,
          pbr.peelingWall?.roughness ?? this.textures.floralRoughness,
          1.5,
          0.94,
          pbr.peelingWall ? 0x916e6b : undefined
        );
      case 9:
        return mk(
          this.textures.bookshelf,
          this.textures.bookshelfNormal,
          this.textures.bookshelfRoughness,
          1.55,
          0.86
        );
      default:
        return mk(
          pbr.peelingWall?.color ?? this.textures.wallpaper,
          pbr.peelingWall?.normal ?? this.textures.wallpaperNormal,
          pbr.peelingWall?.roughness ?? this.textures.wallpaperRoughness,
          1.55,
          0.94,
          pbr.peelingWall ? 0xa49f92 : undefined
        );
    }
  }

  private addMoonShaftAndPool(
    floor: FloorIndex,
    x: number,
    floorY: number,
    z: number,
    shaftW: number,
    shaftH: number,
    rotY: number,
    rotZ: number,
    opacity = 0.12
  ): void {
    const targetGroup = this.floorArch[floor];
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.lightShaft,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      color: 0x7ea2ca,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(shaftW, shaftH), mat);
    m.position.set(x, floorY + shaftH * 0.42, z);
    m.rotation.set(0, rotY, rotZ);
    targetGroup.add(m);

    // Subtle cool moonlight pool decal on the floorboards beneath the shaft
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(shaftW * 1.35, shaftW * 1.15),
      new THREE.MeshBasicMaterial({
        map: this.textures.lightPoolMoon,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + Math.sin(rotZ) * 0.55, floorY + 0.018, z);
    targetGroup.add(pool);
  }

  private buildMansionArchitecture(world: WorldState): void {
    const cs = CELL_SIZE;
    const fh = FLOOR_HEIGHT;
    const usePbr = this.currentQuality !== 'low';
    const useShadows = this.currentQuality === 'high' && !this.isSoftwareGl && !this.isMobileGpu;
    const pbr = getPbrTexturePack();
    const mkArch = (opts: {
      map?: THREE.Texture | null;
      color?: number;
      bump?: THREE.Texture | null;
      bumpScale?: number;
      normalMap?: THREE.Texture | null;
      normalScale?: number;
      roughness?: number;
      roughnessMap?: THREE.Texture | null;
      metalness?: number;
      envMapIntensity?: number;
      side?: THREE.Side;
    }) =>
      usePbr
        ? new THREE.MeshStandardMaterial({
            ...(opts.map ? { map: opts.map } : {}),
            ...(opts.color !== undefined ? { color: opts.color } : {}),
            bumpMap: opts.bump ?? null,
            bumpScale: opts.bumpScale ?? 0.025,
            normalMap: opts.normalMap ?? null,
            normalScale: new THREE.Vector2(opts.normalScale ?? 1.25, opts.normalScale ?? 1.25),
            roughnessMap: opts.roughnessMap ?? null,
            roughness: opts.roughness ?? 0.9,
            metalness: opts.metalness ?? 0.02,
            envMapIntensity: Math.min(0.28, opts.envMapIntensity ?? 0.26),
            side: opts.side ?? THREE.FrontSide,
          })
        : new THREE.MeshLambertMaterial({
            ...(opts.map ? { map: opts.map } : {}),
            color: opts.color ?? 0xffffff,
            side: opts.side ?? THREE.FrontSide,
          });

    const wallH = fh - 0.18;
    const wallGeo = new THREE.BoxGeometry(cs, wallH, cs);
    const slabGeo = new THREE.BoxGeometry(cs, 0.22, cs);
    const ceilGeo = new THREE.PlaneGeometry(cs, cs);

    const matCache = new Map<number, THREE.Material>();
    const getWallMat = (t: number) => {
      if (!matCache.has(t)) matCache.set(t, this.wallMaterial(t));
      return matCache.get(t)!;
    };

    const woodFloorMat = mkArch({
      color: pbr.seamlessWood ? 0x7a6552 : pbr.planks ? 0x6c5e52 : undefined,
      map: pbr.seamlessWood?.color ?? pbr.planks?.color ?? this.textures.floorWood,
      normalMap: pbr.seamlessWood?.normal ?? pbr.planks?.normal ?? null,
      normalScale: 1.4,
      bump: pbr.seamlessWood || pbr.planks ? null : this.textures.floorWoodBump,
      bumpScale: 0.036,
      roughnessMap: pbr.seamlessWood?.roughness ?? pbr.planks?.roughness ?? this.textures.floorWoodRoughness,
      roughness: 1.0,
      envMapIntensity: pbr.seamlessWood || pbr.planks ? 0.85 : 1.0,
    });
    const atticWoodFloorMat = mkArch({
      color: pbr.oldBoards ? 0x746b60 : 0x5c5044,
      map: pbr.oldBoards?.color ?? pbr.planks?.color ?? this.textures.atticWood,
      normalMap: pbr.oldBoards?.normal ?? pbr.planks?.normal ?? this.textures.atticNormal,
      normalScale: 1.45,
      roughnessMap: pbr.oldBoards?.roughness ?? pbr.planks?.roughness ?? this.textures.atticRoughness,
      roughness: 1.0,
      envMapIntensity: 0.65,
    });
    const carpetMat = mkArch({ map: this.textures.floorCarpet, roughness: 0.98, envMapIntensity: 0.35 });
    const tileFloorMat = mkArch({
      map: this.textures.floorTile,
      normalMap: this.textures.tileNormal,
      normalScale: 1.1,
      roughnessMap: this.textures.tileRoughness,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 1.1,
    });
    const stoneFloorMat = mkArch({
      map: this.textures.floorStone,
      normalMap: this.textures.stoneNormal,
      normalScale: 1.5,
      roughnessMap: this.textures.stoneRoughness,
      roughness: 1.0,
      envMapIntensity: 0.6,
    });
    const dirtFloorMat = mkArch({
      color: pbr.courtyardDirt ? 0x90877c : undefined,
      map: pbr.courtyardDirt?.color ?? this.textures.floorDirt,
      normalMap: pbr.courtyardDirt?.normal ?? null,
      normalScale: 1.65,
      roughnessMap: pbr.courtyardDirt?.roughness ?? null,
      roughness: 1.0,
      envMapIntensity: 0.28,
    });
    const ceilMat = mkArch({
      map: this.textures.ceilingPlaster,
      normalMap: this.textures.ceilingNormal,
      normalScale: 1.15,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const railWoodMat = mkArch({
      color: 0x4b3d31,
      map: pbr.oakVeneerCol ?? this.textures.mahogany,
      normalMap: pbr.planks?.normal ?? this.textures.mahoganyNormal,
      normalScale: 1.1,
      roughness: 0.56,
      envMapIntensity: 0.82,
    });
    const frameTrimMat = mkArch({
      color: 0x2f231a,
      normalMap: this.textures.mahoganyNormal,
      normalScale: 1.0,
      roughness: 0.64,
      envMapIntensity: 0.78,
    });
    const weatheredDoorMat = mkArch({
      color: pbr.seamlessWood ? 0x68503c : undefined,
      map: pbr.seamlessWood?.color ?? this.textures.doorWood,
      normalMap: pbr.seamlessWood?.normal ?? this.textures.doorNormal,
      normalScale: 1.35,
      roughnessMap: pbr.seamlessWood?.roughness ?? this.textures.doorRoughness,
      roughness: 1.0,
      envMapIntensity: 0.88,
    });
    const cellarDoorMat = mkArch({
      map: this.textures.cellarDoorWood,
      normalMap: this.textures.doorNormal,
      normalScale: 1.3,
      roughness: 0.86,
    });
    const secretBookMat = mkArch({
      map: this.textures.bookshelf,
      normalMap: this.textures.bookshelfNormal,
      normalScale: 1.4,
      roughnessMap: this.textures.bookshelfRoughness,
      roughness: 1.0,
    });

    const pickFloorMat = (f: FloorIndex, x: number, z: number) => {
      const room = world.rooms.find(
        (r) =>
          r.floor === f &&
          r.id !== 'gallery' &&
          r.id !== 'hall_down' &&
          x >= r.x1 &&
          x <= r.x2 &&
          z >= r.z1 &&
          z <= r.z2
      );
      const theme = room?.floorTheme ?? 'wood';
      if (theme === 'tile') return tileFloorMat;
      if (theme === 'stone') return stoneFloorMat;
      if (theme === 'dirt') return dirtFloorMat;
      if (theme === 'carpet') return carpetMat;
      if (f === ATTIC_FLOOR) return atticWoodFloorMat;
      return woodFloorMat;
    };

    const solidBuckets: Array<Map<number, THREE.Vector3[]>> = [
      new Map(),
      new Map(),
      new Map(),
      new Map(),
    ];
    const floorBuckets: Array<Map<THREE.Material, THREE.Vector3[]>> = [
      new Map(),
      new Map(),
      new Map(),
      new Map(),
    ];
    const ceilPositions: [THREE.Vector3[], THREE.Vector3[], THREE.Vector3[], THREE.Vector3[]] = [[], [], [], []];
    const crawlPositions: Array<{
      floor: FloorIndex;
      x: number;
      y: number;
      z: number;
      orientH: boolean;
      wallTile: number;
      hasNegEnd: boolean;
      hasPosEnd: boolean;
    }> = [];

    for (let f = 0; f < NUM_FLOORS; f++) {
      const fi = f as FloorIndex;
      const grid = world.floors[f];
      const baseY = floorToY(fi);

      for (let z = 0; z < MAP_HEIGHT; z++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
          const tile = grid[z][x];
          const wx = (x + 0.5) * cs;
          const wz = (z + 0.5) * cs;

          const isStair01Hole = f === GROUND_FLOOR && tile === 11 && isStair01(x, z);
          const isStair12Hole = f === UPPER_FLOOR && tile === 11 && isStair12(x, z);
          const isStair23Hole = f === ATTIC_FLOOR && tile === 11 && isStair23(x, z);
          if (tile !== 10 && !isStair01Hole && !isStair12Hole && !isStair23Hole) {
            const fm = pickFloorMat(fi, x, z);
            if (!floorBuckets[fi].has(fm)) floorBuckets[fi].set(fm, []);
            floorBuckets[fi].get(fm)!.push(new THREE.Vector3(wx, baseY - 0.11, wz));
          }

          // Proper damp slate-grey plaster ceilings over EVERY indoor walkable floor, atrium ceiling, stairwell & crawlway (open sky only above Ground Atrium lower slab, Breached Roof & Courtyard)
          const isStairTile =
            (f === GROUND_FLOOR && tile === 11 && isStair01(x, z)) ||
            (f === UPPER_FLOOR && tile === 11 && isStair12(x, z)) ||
            (f === ATTIC_FLOOR && tile === 11 && isStair23(x, z));
          const isUpperAtriumOpen =
            f === UPPER_FLOOR &&
            x >= ATRIUM_BOUNDS.x1 &&
            x <= ATRIUM_BOUNDS.x2 &&
            z >= ATRIUM_BOUNDS.z1 &&
            z <= ATRIUM_BOUNDS.z2;
          if (tile === 0 || tile === 7 || tile === 13 || isStairTile || isUpperAtriumOpen) {
            const isAtriumBelow =
              f === GROUND_FLOOR &&
              x >= ATRIUM_BOUNDS.x1 &&
              x <= ATRIUM_BOUNDS.x2 &&
              z >= ATRIUM_BOUNDS.z1 &&
              z <= ATRIUM_BOUNDS.z2;
            const isBreachedRoof =
              f === ATTIC_FLOOR &&
              x >= BREACHED_ROOF_BOUNDS.x1 &&
              x <= BREACHED_ROOF_BOUNDS.x2 &&
              z >= BREACHED_ROOF_BOUNDS.z1 &&
              z <= BREACHED_ROOF_BOUNDS.z2;
            const isCourtyardSky =
              f === GROUND_FLOOR &&
              x >= COURTYARD_BOUNDS.x1 &&
              x <= COURTYARD_BOUNDS.x2 &&
              z >= COURTYARD_BOUNDS.z1 &&
              z <= COURTYARD_BOUNDS.z2;
            if (!isAtriumBelow && !isBreachedRoof && !isCourtyardSky) {
              ceilPositions[fi].push(new THREE.Vector3(wx, baseY + fh - 0.23, wz));
            }
          }

          if (tile === 13) {
            const nVal = z > 0 ? grid[z - 1][x] : 0;
            const sVal = z < MAP_HEIGHT - 1 ? grid[z + 1][x] : 0;
            const eVal = x < MAP_WIDTH - 1 ? grid[z][x + 1] : 0;
            const wVal = x > 0 ? grid[z][x - 1] : 0;
            const nWall = nVal >= 1 && nVal <= 9 && nVal !== 7;
            const sWall = sVal >= 1 && sVal <= 9 && sVal !== 7;
            const isWalkNeighbor = (v: number) => v === 0 || v === 11 || v === 13;
            const horizOpen = isWalkNeighbor(wVal) || isWalkNeighbor(eVal);
            const vertOpen = isWalkNeighbor(nVal) || isWalkNeighbor(sVal);
            const orientH = horizOpen && !vertOpen ? true : vertOpen && !horizOpen ? false : Boolean(nWall || sWall);
            const wallTile = nWall
              ? nVal
              : sWall
              ? sVal
              : wVal >= 1 && wVal <= 9 && wVal !== 7
              ? wVal
              : eVal >= 1 && eVal <= 9 && eVal !== 7
              ? eVal
              : f === ATTIC_FLOOR
              ? 5
              : f === UPPER_FLOOR
              ? 8
              : f === BASEMENT_FLOOR
              ? 4
              : 2;
            const hasNegEnd = orientH ? wVal !== 13 : nVal !== 13;
            const hasPosEnd = orientH ? eVal !== 13 : sVal !== 13;
            crawlPositions.push({ floor: fi, x: wx, y: baseY, z: wz, orientH, wallTile, hasNegEnd, hasPosEnd });
          }

          if (tile >= 1 && tile <= 9 && tile !== 7) {
            if (!solidBuckets[fi].has(tile)) solidBuckets[fi].set(tile, []);
            solidBuckets[fi].get(tile)!.push(new THREE.Vector3(wx, baseY + wallH / 2, wz));
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    for (let f = 0; f < NUM_FLOORS; f++) {
      const fi = f as FloorIndex;
      const targetGroup = this.floorArch[fi];
      solidBuckets[fi].forEach((positions, tile) => {
        const im = new THREE.InstancedMesh(wallGeo, getWallMat(tile), positions.length);
        im.receiveShadow = useShadows;
        im.castShadow = useShadows;
        positions.forEach((p, idx) => {
          dummy.position.copy(p);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        targetGroup.add(im);
      });

      floorBuckets[fi].forEach((positions, mat) => {
        const im = new THREE.InstancedMesh(slabGeo, mat, positions.length);
        im.receiveShadow = useShadows;
        im.castShadow = false; // Floor slabs receive shadows only (saves 50% shadow draw overhead)
        positions.forEach((p, idx) => {
          dummy.position.copy(p);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        targetGroup.add(im);
      });

      if (ceilPositions[fi].length > 0) {
        const im = new THREE.InstancedMesh(ceilGeo, ceilMat, ceilPositions[fi].length);
        im.receiveShadow = useShadows;
        im.castShadow = false;
        ceilPositions[fi].forEach((p, idx) => {
          dummy.position.copy(p);
          dummy.rotation.set(Math.PI / 2, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        targetGroup.add(im);
      }
    }

    // STRICTLY NON-OVERLAPPING Granny-style enclosed crouch tunnels (ZERO coplanar Z-fighting!)
    if (crawlPositions.length > 0) {
      const tunnelW = 1.16;
      const tunnelH = 1.16;
      const linerT = 0.08;
      const halfSpan = tunnelW * 0.5 + linerT; // 0.66
      const sideW = cs * 0.5 - halfSpan; // 0.64 (fills outer wall cleanly from 0.66..1.30)
      const headerH = Math.max(0.2, wallH - (tunnelH + linerT)); // starts cleanly at 1.24

      const sideWallGeo = new THREE.BoxGeometry(cs, wallH, sideW);
      const headerGeo = new THREE.BoxGeometry(cs, headerH, halfSpan * 2);
      const linerSideGeo = new THREE.BoxGeometry(cs, tunnelH, linerT);
      const linerTopGeo = new THREE.BoxGeometry(cs, linerT, halfSpan * 2);
      const linerFloorGeo = new THREE.BoxGeometry(cs, 0.02, tunnelW);
      const frameFaceGeo = new THREE.BoxGeometry(0.11, tunnelH + linerT, 0.11);
      const frameTopGeoCrawl = new THREE.BoxGeometry(0.11, 0.11, halfSpan * 2 + 0.08);

      // World-space UV scaling so wallpaper stripes stay crisp & proportional beside narrow tunnels
      const sideUv = sideWallGeo.attributes.uv;
      if (sideUv) {
        const uS = sideW / cs;
        for (let i = 0; i < sideUv.count; i++) sideUv.setX(i, sideUv.getX(i) * uS);
        sideUv.needsUpdate = true;
      }
      const headUv = headerGeo.attributes.uv;
      if (headUv) {
        const vS = headerH / wallH;
        for (let i = 0; i < headUv.count; i++) headUv.setY(i, 1 - (1 - headUv.getY(i)) * vS);
        headUv.needsUpdate = true;
      }

      const tunnelWoodMat = mkArch({
        map: pbr.oldBoards?.color ?? pbr.planks?.color ?? this.textures.atticWood,
        normalMap: pbr.oldBoards?.normal ?? pbr.planks?.normal ?? this.textures.atticNormal,
        normalScale: 1.35,
        roughnessMap: pbr.oldBoards?.roughness ?? pbr.planks?.roughness ?? this.textures.atticRoughness,
        color: 0x6a5f54,
        roughness: 1.0,
      });
      const tunnelFloorMat = mkArch({
        map: pbr.oldBoards?.color ?? pbr.planks?.color ?? this.textures.atticWood,
        normalMap: pbr.oldBoards?.normal ?? pbr.planks?.normal ?? this.textures.atticNormal,
        normalScale: 1.25,
        roughnessMap: pbr.oldBoards?.roughness ?? pbr.planks?.roughness ?? this.textures.atticRoughness,
        color: 0x595046,
        roughness: 1.0,
      });
      tunnelFloorMat.polygonOffset = true;
      tunnelFloorMat.polygonOffsetFactor = -2;
      tunnelFloorMat.polygonOffsetUnits = -2;

      for (let f = 0; f < NUM_FLOORS; f++) {
        const fi = f as FloorIndex;
        const floorCrawls = crawlPositions.filter((c) => c.floor === fi);
        if (floorCrawls.length === 0) continue;
        const targetGroup = this.floorArch[fi];

        const sideByTile = new Map<number, THREE.Matrix4[]>();
        const headByTile = new Map<number, THREE.Matrix4[]>();
        const linerSideMats: THREE.Matrix4[] = [];
        const linerTopMats: THREE.Matrix4[] = [];
        const linerFloorMats: THREE.Matrix4[] = [];
        const faceSideMats: THREE.Matrix4[] = [];
        const faceTopMats: THREE.Matrix4[] = [];

        floorCrawls.forEach((p) => {
          const ry = p.orientH ? 0 : Math.PI / 2;
          const wt = p.wallTile;
          if (!sideByTile.has(wt)) sideByTile.set(wt, []);
          if (!headByTile.has(wt)) headByTile.set(wt, []);

          // Header wall starts strictly above top liner (no coplanar overlap)
          dummy.position.set(p.x, p.y + tunnelH + linerT + headerH * 0.5, p.z);
          dummy.rotation.set(0, ry, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          headByTile.get(wt)!.push(dummy.matrix.clone());

          // Top liner spans [-halfSpan..+halfSpan] strictly in [tunnelH .. tunnelH+linerT]
          dummy.position.set(p.x, p.y + tunnelH + linerT * 0.5, p.z);
          dummy.updateMatrix();
          linerTopMats.push(dummy.matrix.clone());

          // Raised floor liner (polygonOffset prevents flicker against base floorboards)
          dummy.position.set(p.x, p.y + 0.018, p.z);
          dummy.updateMatrix();
          linerFloorMats.push(dummy.matrix.clone());

          const sideOff = halfSpan + sideW * 0.5; // 0.98 (edge 0.66..1.30)
          const linerOff = tunnelW * 0.5 + linerT * 0.5; // 0.62 (edge 0.58..0.66)
          for (const s of [-1, 1]) {
            if (p.orientH) {
              dummy.position.set(p.x, p.y + wallH * 0.5, p.z + s * sideOff);
              dummy.rotation.set(0, 0, 0);
            } else {
              dummy.position.set(p.x + s * sideOff, p.y + wallH * 0.5, p.z);
              dummy.rotation.set(0, Math.PI / 2, 0);
            }
            dummy.updateMatrix();
            sideByTile.get(wt)!.push(dummy.matrix.clone());

            if (p.orientH) {
              dummy.position.set(p.x, p.y + tunnelH * 0.5, p.z + s * linerOff);
              dummy.rotation.set(0, 0, 0);
            } else {
              dummy.position.set(p.x + s * linerOff, p.y + tunnelH * 0.5, p.z);
              dummy.rotation.set(0, Math.PI / 2, 0);
            }
            dummy.updateMatrix();
            linerSideMats.push(dummy.matrix.clone());
          }

          // Proud mouth trim frames ONLY on open ends facing non-crawlspace tiles (zero overlap!)
          for (const [end, shouldPlace] of [
            [-1, p.hasNegEnd],
            [1, p.hasPosEnd],
          ] as const) {
            if (!shouldPlace) continue;
            const ex = p.orientH ? p.x + end * (cs * 0.5 + 0.056) : p.x;
            const ez = p.orientH ? p.z : p.z + end * (cs * 0.5 + 0.056);
            dummy.position.set(ex, p.y + tunnelH + linerT + 0.04, ez);
            dummy.rotation.set(0, ry, 0);
            dummy.updateMatrix();
            faceTopMats.push(dummy.matrix.clone());

            for (const s of [-1, 1]) {
              const sx = p.orientH ? ex : ex + s * (halfSpan + 0.015);
              const sz = p.orientH ? ez + s * (halfSpan + 0.015) : ez;
              dummy.position.set(sx, p.y + (tunnelH + linerT) * 0.5, sz);
              dummy.rotation.set(0, ry, 0);
              dummy.updateMatrix();
              faceSideMats.push(dummy.matrix.clone());
            }
          }
        });

        sideByTile.forEach((mats, tile) => {
          const im = new THREE.InstancedMesh(sideWallGeo, getWallMat(tile), mats.length);
          im.receiveShadow = useShadows;
          im.castShadow = useShadows;
          mats.forEach((m, i) => im.setMatrixAt(i, m));
          im.instanceMatrix.needsUpdate = true;
          targetGroup.add(im);
        });
        headByTile.forEach((mats, tile) => {
          const im = new THREE.InstancedMesh(headerGeo, getWallMat(tile), mats.length);
          im.receiveShadow = useShadows;
          im.castShadow = useShadows;
          mats.forEach((m, i) => im.setMatrixAt(i, m));
          im.instanceMatrix.needsUpdate = true;
          targetGroup.add(im);
        });
        const addIM = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cast = false) => {
          if (!mats.length) return;
          const im = new THREE.InstancedMesh(geo, mat, mats.length);
          im.receiveShadow = useShadows;
          im.castShadow = cast && useShadows;
          mats.forEach((m, i) => im.setMatrixAt(i, m));
          im.instanceMatrix.needsUpdate = true;
          targetGroup.add(im);
        };
        addIM(linerSideGeo, tunnelWoodMat, linerSideMats, true);
        addIM(linerTopGeo, tunnelWoodMat, linerTopMats, true);
        addIM(linerFloorGeo, tunnelFloorMat, linerFloorMats, false);
        addIM(frameFaceGeo, frameTrimMat, faceSideMats, false);
        addIM(frameTopGeoCrawl, frameTrimMat, faceTopMats, false);
      }
    }

    // Add Front Exit Door lock assembly on Ground Floor Main Hall south wall facing North (-Z)
    const exitOverlay = createExitDoorLockOverlay(cs * 1.92, fh * 0.88);
    exitOverlay.group.position.set(EXIT_CENTER_X * cs, floorToY(GROUND_FLOOR), (EXIT_DOOR_Z - 0.05) * cs);
    exitOverlay.group.rotation.y = Math.PI;
    this.floorArch[GROUND_FLOOR].add(exitOverlay.group);
    this.exitDoorRig = exitOverlay;

    // Real-life Victorian interior doors: 1.18m wide x 2.18m tall with SOLID wall infill piers filling the 2.6m cell!
    const doorW = 1.18;
    const doorH = 2.18;
    const sidePierW = (cs - doorW) * 0.5;
    const headerH = wallH - doorH;

    const doorGeo = new THREE.BoxGeometry(doorW, doorH, 0.11);
    const secretGeo = new THREE.BoxGeometry(cs * 0.98, wallH * 0.96, 0.42);
    const infillSideGeo = new THREE.BoxGeometry(sidePierW, wallH, cs * 0.42);
    const infillTopGeo = new THREE.BoxGeometry(doorW + 0.08, headerH, cs * 0.42);
    // Scale infill wallpaper UVs to world-space width so stripes never squish around doors!
    const sideUv = infillSideGeo.attributes.uv;
    if (sideUv) {
      const uScale = sidePierW / cs;
      for (let i = 0; i < sideUv.count; i++) {
        sideUv.setX(i, sideUv.getX(i) * uScale);
      }
      sideUv.needsUpdate = true;
    }
    const topUv = infillTopGeo.attributes.uv;
    if (topUv) {
      const uScale = (doorW + 0.08) / cs;
      const vScale = headerH / wallH;
      for (let i = 0; i < topUv.count; i++) {
        topUv.setXY(i, topUv.getX(i) * uScale, 1 - (1 - topUv.getY(i)) * vScale);
      }
      topUv.needsUpdate = true;
    }
    const frameTopGeo = new THREE.BoxGeometry(doorW + 0.28, 0.16, cs * 0.48);
    const jambGeo = new THREE.BoxGeometry(0.14, doorH + 0.06, cs * 0.48);
    const handleGeo = new THREE.SphereGeometry(0.048, 8, 8);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xa68a52, metalness: 0.78, roughness: 0.34 });

    const jambTransforms: [THREE.Matrix4[], THREE.Matrix4[], THREE.Matrix4[], THREE.Matrix4[]] = [[], [], [], []];
    const sidePierByTile: [
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
    ] = [new Map(), new Map(), new Map(), new Map()];
    const topPierByTile: [
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
      Map<number, THREE.Matrix4[]>,
    ] = [new Map(), new Map(), new Map(), new Map()];
    const lintelTransforms: [THREE.Matrix4[], THREE.Matrix4[], THREE.Matrix4[], THREE.Matrix4[]] = [[], [], [], []];

    const pickAdjacentWallTile = (floor: number, x: number, z: number, orient: 'h' | 'v'): number => {
      const grid = world.floors[floor];
      const checks: Array<[number, number]> =
        orient === 'h'
          ? [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]
          : [[x, z - 1], [x, z + 1], [x - 1, z], [x + 1, z]];
      for (const [cx, cz] of checks) {
        if (cz >= 0 && cz < MAP_HEIGHT && cx >= 0 && cx < MAP_WIDTH) {
          const t = grid[cz][cx];
          if (t >= 1 && t <= 9 && t !== 7) return t;
        }
      }
      return 1;
    };

    Object.values(world.doors).forEach((d) => {
      const wx = (d.x + 0.5) * cs;
      const wz = (d.z + 0.5) * cs;
      const baseY = floorToY(d.floor);
      const baseRotY = d.orientation === 'h' ? 0 : Math.PI / 2;
      const df = d.floor;

      if (!d.isSecretBookcase) {
        const wTile = pickAdjacentWallTile(d.floor, d.x, d.z, d.orientation);
        if (!sidePierByTile[df].has(wTile)) sidePierByTile[df].set(wTile, []);
        if (!topPierByTile[df].has(wTile)) topPierByTile[df].set(wTile, []);

        // Molded lintel trim + header infill wall above the 2.18m door
        dummy.position.set(wx, baseY + doorH + 0.08, wz);
        dummy.rotation.set(0, baseRotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lintelTransforms[df].push(dummy.matrix.clone());

        dummy.position.set(wx, baseY + doorH + headerH * 0.5, wz);
        dummy.updateMatrix();
        topPierByTile[df].get(wTile)!.push(dummy.matrix.clone());

        // Solid left/right wall infill piers + molded door jambs
        for (const side of [-1, 1]) {
          const pierOff = doorW * 0.5 + sidePierW * 0.5;
          const jambOff = doorW * 0.5 + 0.06;
          if (d.orientation === 'h') {
            dummy.position.set(wx + side * pierOff, baseY + wallH * 0.5, wz);
          } else {
            dummy.position.set(wx, baseY + wallH * 0.5, wz + side * pierOff);
          }
          dummy.rotation.set(0, baseRotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          sidePierByTile[df].get(wTile)!.push(dummy.matrix.clone());

          if (d.orientation === 'h') {
            dummy.position.set(wx + side * jambOff, baseY + doorH * 0.5, wz);
          } else {
            dummy.position.set(wx, baseY + doorH * 0.5, wz + side * jambOff);
          }
          dummy.updateMatrix();
          jambTransforms[df].push(dummy.matrix.clone());
        }
      }

      const pivot = new THREE.Group();
      if (d.isSecretBookcase) {
        pivot.position.set(wx, baseY, wz);
        pivot.rotation.y = baseRotY;
        const leaf = new THREE.Mesh(secretGeo, secretBookMat);
        leaf.position.set(0, wallH * 0.48, 0);
        pivot.add(leaf);
        this.floorArch[df].add(pivot);
        this.doorPivots.set(d.key, {
          group: pivot,
          baseRotY,
          basePos: pivot.position.clone(),
          orientation: d.orientation,
          isSecretBookcase: true,
        });
        return;
      }

      if (d.orientation === 'h') {
        pivot.position.set(wx - doorW * 0.5, baseY, wz);
      } else {
        pivot.position.set(wx, baseY, wz + doorW * 0.5);
      }
      pivot.rotation.y = baseRotY;

      // Precision-fitted PBR paneled wood door leaf anchored flush inside the jamb with 3 forged iron hinges at x = 0
      const doorLeafMat = d.isCellarDoor ? cellarDoorMat : weatheredDoorMat;
      const leaf = new THREE.Mesh(doorGeo, doorLeafMat);
      leaf.position.set(doorW * 0.5, doorH * 0.5, 0);
      leaf.castShadow = useShadows;
      leaf.receiveShadow = useShadows;
      pivot.add(leaf);

      // Raised stiles, rails, and recessed decorative panels on both sides of the door leaf
      const trimMat = new THREE.MeshStandardMaterial({
        color: d.isCellarDoor ? 0x2a1f18 : 0x3b2c22,
        roughness: 0.88,
        metalness: 0.04,
      });
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.82, roughness: 0.42 });

      const panelGeoUpper = new THREE.BoxGeometry(doorW - 0.34, 0.72, 0.025);
      const panelGeoLower = new THREE.BoxGeometry(doorW - 0.34, 0.64, 0.025);
      const centerRail = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, 0.14, 0.135), trimMat);
      centerRail.position.set(doorW * 0.5, 1.06, 0);
      const bottomKick = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, 0.18, 0.135), trimMat);
      bottomKick.position.set(doorW * 0.5, 0.09, 0);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, 0.16, 0.135), trimMat);
      topRail.position.set(doorW * 0.5, doorH - 0.08, 0);
      pivot.add(centerRail, bottomKick, topRail);

      for (const sideZ of [-0.056, 0.056]) {
        const upPanel = new THREE.Mesh(panelGeoUpper, trimMat);
        upPanel.position.set(doorW * 0.5, 1.62, sideZ);
        const lowPanel = new THREE.Mesh(panelGeoLower, trimMat);
        lowPanel.position.set(doorW * 0.5, 0.58, sideZ);
        pivot.add(upPanel, lowPanel);
      }

      // 3 forged iron hinge knuckles flush along the jamb hinge pin (x = 0)
      const hingeGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8);
      const strapGeo = new THREE.BoxGeometry(0.22, 0.048, 0.138);
      for (const hy of [0.34, 1.08, 1.84]) {
        const knuckle = new THREE.Mesh(hingeGeo, ironMat);
        knuckle.position.set(0.012, hy, 0);
        const strap = new THREE.Mesh(strapGeo, ironMat);
        strap.position.set(0.11, hy, 0);
        pivot.add(knuckle, strap);
      }

      // Brass mortise backplates and lever handles on both faces
      const plateGeo = new THREE.BoxGeometry(0.075, 0.22, 0.018);
      const leverGeo = new THREE.BoxGeometry(0.12, 0.024, 0.028);
      for (const sideZ of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, brassMat);
        plate.position.set(doorW - 0.14, 1.02, sideZ * 0.068);
        const knob = new THREE.Mesh(handleGeo, brassMat);
        knob.position.set(doorW - 0.14, 1.04, sideZ * 0.095);
        const lever = new THREE.Mesh(leverGeo, brassMat);
        lever.position.set(doorW - 0.19, 1.04, sideZ * 0.105);
        pivot.add(plate, knob, lever);
      }

      if (d.isCellarDoor) {
        const ironLock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.14), ironMat);
        ironLock.position.set(doorW - 0.22, 1.24, 0.0);
        pivot.add(ironLock);
      }

      this.floorArch[df].add(pivot);
      this.doorPivots.set(d.key, {
        group: pivot,
        baseRotY,
        basePos: pivot.position.clone(),
        orientation: d.orientation,
      });
    });

    for (let f = 0; f < NUM_FLOORS; f++) {
      const fi = f as FloorIndex;
      const targetGroup = this.floorArch[fi];
      if (jambTransforms[fi].length > 0) {
        const jambIM = new THREE.InstancedMesh(jambGeo, frameTrimMat, jambTransforms[fi].length);
        jambTransforms[fi].forEach((m, i) => jambIM.setMatrixAt(i, m));
        jambIM.instanceMatrix.needsUpdate = true;
        targetGroup.add(jambIM);
      }
      if (lintelTransforms[fi].length > 0) {
        const lintelIM = new THREE.InstancedMesh(frameTopGeo, frameTrimMat, lintelTransforms[fi].length);
        lintelTransforms[fi].forEach((m, i) => lintelIM.setMatrixAt(i, m));
        lintelIM.instanceMatrix.needsUpdate = true;
        targetGroup.add(lintelIM);
      }
      sidePierByTile[fi].forEach((mats, wTile) => {
        if (mats.length === 0) return;
        const pierIM = new THREE.InstancedMesh(infillSideGeo, getWallMat(wTile), mats.length);
        pierIM.receiveShadow = useShadows;
        pierIM.castShadow = useShadows;
        mats.forEach((m, i) => pierIM.setMatrixAt(i, m));
        pierIM.instanceMatrix.needsUpdate = true;
        targetGroup.add(pierIM);
      });
      topPierByTile[fi].forEach((mats, wTile) => {
        if (mats.length === 0) return;
        const topIM = new THREE.InstancedMesh(infillTopGeo, getWallMat(wTile), mats.length);
        topIM.receiveShadow = useShadows;
        topIM.castShadow = useShadows;
        mats.forEach((m, i) => topIM.setMatrixAt(i, m));
        topIM.instanceMatrix.needsUpdate = true;
        targetGroup.add(topIM);
      });
    }

    // Build ALL 3 Walkable Wooden Staircases (0↔1 Basement, 1↔2 Grand Hall, 2↔3 Attic)
    const stairSets: Array<{ xStart: number; xEnd: number; lowerFloor: 0 | 1 | 2 }> = [
      { xStart: STAIR01_X1, xEnd: STAIR01_X2, lowerFloor: 0 },
      { xStart: STAIR12_X1, xEnd: STAIR12_X2, lowerFloor: 1 },
      { xStart: STAIR23_X1, xEnd: STAIR23_X2, lowerFloor: 2 },
    ];
    const treadMat = new THREE.MeshStandardMaterial({
      map: pbr.planks?.color ?? this.textures.floorWood,
      normalMap: pbr.planks?.normal ?? null,
      roughnessMap: pbr.planks?.roughness ?? null,
      color: pbr.planks ? 0x685a4c : 0xffffff,
      roughness: 0.95,
    });
    const balusterTransforms: THREE.Matrix4[] = [];
    const balusterGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.96, 6);
    const treadTransforms1: THREE.Matrix4[] = [];
    const treadTransforms2: THREE.Matrix4[] = [];
    const zSouth = STAIR_Z_MAX + 0.95;
    const zNorth = STAIR_Z_MIN + 0.05;
    const treadGeo1 = new THREE.BoxGeometry(cs, fh / 16, ((zSouth - zNorth) * cs) / 16 + 0.06);
    const treadGeo2 = new THREE.BoxGeometry(2 * cs, fh / 16, ((zSouth - zNorth) * cs) / 16 + 0.06);

    for (const s of stairSets) {
      const spanTiles = s.xEnd - s.xStart + 1;
      const centerX = ((s.xStart + s.xEnd + 1) / 2) * cs;
      const steps = 16;
      const stepRise = fh / steps;
      const baseY = floorToY(s.lowerFloor);

      for (let i = 0; i < steps; i++) {
        const zWorld = (zSouth - ((i + 0.5) * (zSouth - zNorth)) / steps) * cs;
        const yWorld = baseY + (i + 0.5) * stepRise;
        dummy.position.set(centerX, yWorld, zWorld);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (spanTiles === 1) treadTransforms1.push(dummy.matrix.clone());
        else treadTransforms2.push(dummy.matrix.clone());
      }

      const dxRail = spanTiles * cs * 0.5 - 0.12;
      const railLen = Math.hypot((zSouth - zNorth) * cs, fh);
      const railPitch = Math.atan2(fh, (zSouth - zNorth) * cs);
      const railGeo = new THREE.BoxGeometry(0.11, 0.09, railLen);

      for (const side of [-1, 1]) {
        const rx = centerX + side * dxRail;
        const rail = new THREE.Mesh(railGeo, railWoodMat);
        rail.position.set(rx, baseY + fh * 0.5 + 0.96, ((zSouth + zNorth) / 2) * cs);
        rail.rotation.x = railPitch;
        this.archGroup.add(rail);

        for (let b = 0; b <= 8; b++) {
          const frac = b / 8;
          const gz = zSouth - frac * (zSouth - zNorth);
          const gy = getStairElevation(gz, s.lowerFloor);
          dummy.position.set(rx, gy + 0.48, gz * cs);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          balusterTransforms.push(dummy.matrix.clone());
        }
      }
    }

    if (treadTransforms1.length > 0) {
      const treadIM1 = new THREE.InstancedMesh(treadGeo1, treadMat, treadTransforms1.length);
      treadTransforms1.forEach((m, i) => treadIM1.setMatrixAt(i, m));
      treadIM1.instanceMatrix.needsUpdate = true;
      this.archGroup.add(treadIM1);
    }
    if (treadTransforms2.length > 0) {
      const treadIM2 = new THREE.InstancedMesh(treadGeo2, treadMat, treadTransforms2.length);
      treadTransforms2.forEach((m, i) => treadIM2.setMatrixAt(i, m));
      treadIM2.instanceMatrix.needsUpdate = true;
      this.archGroup.add(treadIM2);
    }

    // Upper Floor Balcony Railing + Floor 1 Basement Pit Guardrails matching stairwell colliders 1:1
    const upperY = floorToY(UPPER_FLOOR);
    const groundY = floorToY(GROUND_FLOOR);
    const addRailEdge = (baseY: number, x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot((x2 - x1) * cs, (z2 - z1) * cs);
      const cx = ((x1 + x2) / 2) * cs;
      const cz = ((z1 + z2) / 2) * cs;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.14), railWoodMat);
      topBar.position.set(cx, baseY + 0.96, cz);
      if (Math.abs(z2 - z1) > Math.abs(x2 - x1)) topBar.rotation.y = Math.PI / 2;
      this.archGroup.add(topBar);
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        dummy.position.set((x1 + (x2 - x1) * t) * cs, baseY + 0.48, (z1 + (z2 - z1) * t) * cs);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        balusterTransforms.push(dummy.matrix.clone());
      }
    };
    addRailEdge(upperY, ATRIUM_BOUNDS.x1 + 0.02, ATRIUM_BOUNDS.z2 + 0.98, ATRIUM_BOUNDS.x2 + 0.98, ATRIUM_BOUNDS.z2 + 0.98);
    addRailEdge(upperY, ATRIUM_BOUNDS.x1 + 0.02, ATRIUM_BOUNDS.z1 + 0.02, ATRIUM_BOUNDS.x1 + 0.02, ATRIUM_BOUNDS.z2 + 0.98);
    addRailEdge(upperY, ATRIUM_BOUNDS.x2 + 0.98, ATRIUM_BOUNDS.z1 + 0.02, ATRIUM_BOUNDS.x2 + 0.98, ATRIUM_BOUNDS.z2 + 0.98);
    // Floor 1 Ground Hall: south & east guardrails shielding the open Basement Stairwell pit (STAIR01)
    addRailEdge(groundY, STAIR01_X1 + 0.04, STAIR_Z_MAX + 0.98, STAIR01_X2 + 0.96, STAIR_Z_MAX + 0.98);
    addRailEdge(groundY, STAIR01_X2 + 0.96, STAIR_Z_MIN + 0.04, STAIR01_X2 + 0.96, STAIR_Z_MAX + 0.98);

    if (balusterTransforms.length > 0) {
      const balIM = new THREE.InstancedMesh(balusterGeo, railWoodMat, balusterTransforms.length);
      balusterTransforms.forEach((m, i) => balIM.setMatrixAt(i, m));
      balIM.instanceMatrix.needsUpdate = true;
      this.archGroup.add(balIM);
    }

    // Attic Breached Roof Rafters & Hanging Wires (Floor 3 = ATTIC_FLOOR)
    const atticY = floorToY(ATTIC_FLOOR);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x261e16, roughness: 0.94 });
    const beamGeo = new THREE.BoxGeometry(0.3, 0.36, 4.2 * cs);
    for (let x = BREACHED_ROOF_BOUNDS.x1; x <= BREACHED_ROOF_BOUNDS.x2; x += 1) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set((x + 0.5) * cs, atticY + fh - 0.16, 2.8 * cs);
      this.floorArch[ATTIC_FLOOR].add(beam);
    }
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.8 + (i % 2) * 0.45, 5), wireMat);
      wire.position.set((7.2 + i * 1.1) * cs, atticY + fh - 0.95, (9.8 + (i % 2) * 0.4) * cs);
      this.floorArch[ATTIC_FLOOR].add(wire);
      this.hangingWires.push(wire);
    }

    // Diagonal Volumetric Moonlight Shafts + Fake-GI Cool Floor Light Pools!
    // Outside Master Bedroom doorway into Upper South Hall
    this.addMoonShaftAndPool(UPPER_FLOOR, 6.4 * cs, floorToY(UPPER_FLOOR), 9.5 * cs, 2.2, 4.2, Math.PI / 4.5, 0.48, 0.34);
    // Main Hall Grand Atrium shaft
    this.addMoonShaftAndPool(GROUND_FLOOR, 8.0 * cs, floorToY(GROUND_FLOOR), 8.8 * cs, 3.0, 5.8, 0.25, 0.22, 0.28);
    // Basement stairwell shaft
    this.addMoonShaftAndPool(BASEMENT_FLOOR, 10.5 * cs, floorToY(BASEMENT_FLOOR), 8.4 * cs, 2.0, 4.0, -Math.PI / 5, -0.35, 0.24);
    // Attic Breached Roof shafts
    this.addMoonShaftAndPool(ATTIC_FLOOR, 8.2 * cs, atticY, 2.6 * cs, 3.4, 4.8, 0, 0.24, 0.42);
    this.addMoonShaftAndPool(ATTIC_FLOOR, 9.6 * cs, atticY, 3.1 * cs, 2.6, 4.5, Math.PI / 3, -0.26, 0.34);

    // Back Courtyard Open-Air Skywell (x=14..15, z=9..12): moonlight column + perimeter yard fence + dead gnarled tree
    this.addMoonShaftAndPool(GROUND_FLOOR, 15.0 * cs, floorToY(GROUND_FLOOR), 10.6 * cs, 3.2, 6.2, 0.12, 0.14, 0.38);
    const fenceMat = mkArch({ color: 0x2c2219, roughness: 0.96 });
    const postGeo = new THREE.BoxGeometry(0.11, 1.05, 0.11);
    const railHGeo = new THREE.BoxGeometry(0.06, 0.09, 3.8 * cs);
    const railXGeo = new THREE.BoxGeometry(1.9 * cs, 0.09, 0.06);
    for (let pz = COURTYARD_BOUNDS.z1; pz <= COURTYARD_BOUNDS.z2 + 1; pz += 1) {
      const post = new THREE.Mesh(postGeo, fenceMat);
      post.position.set(15.92 * cs, 0.525, pz * cs);
      this.floorArch[GROUND_FLOOR].add(post);
    }
    for (const ry of [0.38, 0.78]) {
      const eastRail = new THREE.Mesh(railHGeo, fenceMat);
      eastRail.position.set(15.92 * cs, ry, 11.0 * cs);
      const southRail = new THREE.Mesh(railXGeo, fenceMat);
      southRail.position.set(15.0 * cs, ry, 12.92 * cs);
      this.floorArch[GROUND_FLOOR].add(eastRail, southRail);
    }
    const deadTree = new THREE.Group();
    const barkMat = mkArch({ color: 0x241c16, roughness: 0.98 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.6, 8), barkMat);
    trunk.position.set(0, 1.8, 0);
    trunk.rotation.z = 0.07;
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 1.45, 6), barkMat);
    b1.position.set(-0.48, 2.85, 0.12);
    b1.rotation.z = 0.75;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 1.25, 6), barkMat);
    b2.position.set(0.32, 3.1, -0.34);
    b2.rotation.set(-0.55, 0.2, -0.62);
    deadTree.add(trunk, b1, b2);
    deadTree.position.set(15.72 * cs, 0, 12.56 * cs);
    this.floorArch[GROUND_FLOOR].add(deadTree);

    // Subtle Floor Debris Decals across all 4 compact floors
    const paperMat = new THREE.MeshStandardMaterial({
      map: this.textures.decalPaper,
      transparent: true,
      roughness: 0.96,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const stainMat = new THREE.MeshStandardMaterial({
      map: this.textures.decalStain,
      transparent: true,
      roughness: 0.94,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const decalGeo = new THREE.PlaneGeometry(1.4, 1.4);
    const papers: Array<[FloorIndex, number, number]> = [
      [0, 10.2, 10.2],
      [0, 3.4, 9.6],
      [1, 8.2, 9.8],
      [1, 2.8, 8.6],
      [2, 6.4, 9.5],
      [2, 12.6, 2.2],
      [3, 8.4, 2.8],
    ];
    papers.forEach(([f, x, z], i) => {
      const m = new THREE.Mesh(decalGeo, paperMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = i * 1.1;
      m.position.set(x * cs, floorToY(f) + 0.015, z * cs);
      this.floorArch[f].add(m);
    });
    const stains: Array<[FloorIndex, number, number]> = [
      [0, 5.2, 3.2],
      [1, 13.5, 2.8],
      [2, 3.2, 1.8],
      [3, 7.6, 2.4],
    ];
    stains.forEach(([f, x, z]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), stainMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x * cs, floorToY(f) + 0.014, z * cs);
      this.floorArch[f].add(m);
    });

    // Subtle translucent cobwebs tucked flush into real ceiling-wall corners
    const webMat = new THREE.MeshBasicMaterial({
      map: this.textures.cobweb,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const webSize = 0.68;
    const webGeo = new THREE.PlaneGeometry(webSize, webSize);
    const ceilTopY = fh - 0.24 - webSize * 0.5;
    const webSpots: Array<[FloorIndex, number, number, number, number]> = [
      [0, 6.06, 12.88, ceilTopY, 0],
      [0, 1.08, 1.12, ceilTopY, Math.PI / 2],
      [1, 6.08, 8.12, ceilTopY, Math.PI / 2],
      [2, 1.08, 6.12, ceilTopY, 0],
      [3, 1.08, 1.12, ceilTopY, 0],
    ];
    webSpots.forEach(([f, x, z, hOff, ry]) => {
      const w = new THREE.Mesh(webGeo, webMat);
      w.position.set(x * cs, floorToY(f) + hOff, z * cs);
      w.rotation.y = ry;
      this.floorArch[f].add(w);
    });

    // Haunted Mansion Landmarks & Furniture across ALL 4 Floors (single source of truth in map.ts)
    MANSION_DECOR_PROPS.forEach((prop, idx) => {
      const mesh = createDecorProp(prop.kind, idx);
      let yOffset = 0;
      if (prop.kind === 'portrait') {
        yOffset = 1.66;
      } else if (prop.kind === 'book_set') {
        // WoodenTable_03 decor is 0.78m; Study interactive table is 0.80m
        yOffset = prop.floor === UPPER_FLOOR && prop.x > 8 ? 0.80 : 0.78;
      } else if (prop.kind === 'chandelier') {
        const isAtriumGrand = prop.floor === GROUND_FLOOR && Math.abs(prop.x - 8.0) < 0.2;
        if (isAtriumGrand) {
          const upperCeilRelY = fh + fh - 0.23;
          const dropLen = 1.55;
          yOffset = upperCeilRelY - dropLen;
          mesh.scale.setScalar(1.32);
          const chain = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.022, dropLen, 8),
            new THREE.MeshStandardMaterial({ color: 0x1e1a17, metalness: 0.72, roughness: 0.5 })
          );
          chain.position.set(prop.x * cs, floorToY(prop.floor) + upperCeilRelY - dropLen * 0.5, prop.z * cs);
          this.floorArch[prop.floor].add(chain);
        } else {
          yOffset = fh - 0.23;
          mesh.scale.setScalar(0.9);
        }
      }
      mesh.position.set(prop.x * cs, floorToY(prop.floor) + yOffset, prop.z * cs);
      mesh.rotation.y = prop.rotY;
      if (prop.kind === 'grandfather_clock') {
        const pend = mesh.getObjectByName('clock_pendulum');
        if (pend) this.clockPendulums.push(pend);
      }
      this.floorArch[prop.floor].add(mesh);
    });

    // Wall sconces + baked warm floor light pools + additive glowing bulb halos (zero PointLight cost!)
    const amberBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd392 });
    const coldBulbMat = new THREE.MeshBasicMaterial({ color: 0xbfd8f5 });
    const sconceBaseMat = new THREE.MeshStandardMaterial({
      color: 0x26201a,
      metalness: 0.68,
      roughness: 0.5,
    });
    const warmPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightPoolWarm,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const coolPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightPoolMoon,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const amberGlowMat = new THREE.SpriteMaterial({
      map: this.textures.sconceGlow,
      color: 0xffa852,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coldGlowMat = new THREE.SpriteMaterial({
      map: this.textures.sconceGlow,
      color: 0x7baee0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const bracketGeo = new THREE.BoxGeometry(0.12, 0.22, 0.12);
    const bulbGeo = new THREE.SphereGeometry(0.072, 6, 6);
    const poolGeo = new THREE.PlaneGeometry(2.3, 2.3);

    const resolveSconceMount = (grid: number[][], sx: number, sz: number) => {
      const gx = Math.floor(sx);
      const gz = Math.floor(sz);
      const fx = sx - gx;
      const fz = sz - gz;
      const isSolidWall = (tx: number, tz: number) => {
        const v = grid[tz]?.[tx] ?? 1;
        return v >= 1 && v <= 9 && v !== 7;
      };
      let mountX = sx * cs;
      let mountZ = sz * cs;
      let rotY = 0;

      if (!isSolidWall(gx, gz)) {
        if (fx < 0.3 && isSolidWall(gx - 1, gz)) {
          mountX = gx * cs;
          rotY = Math.PI / 2;
        } else if (fx > 0.7 && isSolidWall(gx + 1, gz)) {
          mountX = (gx + 1) * cs;
          rotY = -Math.PI / 2;
        } else if (fz < 0.3 && isSolidWall(gx, gz - 1)) {
          mountZ = gz * cs;
          rotY = 0;
        } else if (fz > 0.7 && isSolidWall(gx, gz + 1)) {
          mountZ = (gz + 1) * cs;
          rotY = Math.PI;
        }
      } else {
        if (fz < 0.3 && !isSolidWall(gx, gz - 1)) {
          mountZ = gz * cs;
          rotY = Math.PI;
        } else if (fz > 0.7 && !isSolidWall(gx, gz + 1)) {
          mountZ = (gz + 1) * cs;
          rotY = 0;
        } else if (fx < 0.3 && !isSolidWall(gx - 1, gz)) {
          mountX = gx * cs;
          rotY = -Math.PI / 2;
        } else if (fx > 0.7 && !isSolidWall(gx + 1, gz)) {
          mountX = (gx + 1) * cs;
          rotY = Math.PI / 2;
        }
      }
      return { mountX, mountZ, rotY };
    };

    for (let f = 0; f < NUM_FLOORS; f++) {
      const fi = f as FloorIndex;
      const floorGrid = world.floors[fi];
      const floorSconces = world.sconces.filter((s) => s.floor === fi);
      if (floorSconces.length === 0) continue;
      const targetGroup = this.floorArch[fi];

      const bracketMats: THREE.Matrix4[] = [];
      const amberBulbMats: THREE.Matrix4[] = [];
      const coldBulbMats: THREE.Matrix4[] = [];
      const warmPoolMats: THREE.Matrix4[] = [];
      const coolPoolMats: THREE.Matrix4[] = [];

      floorSconces.forEach((s) => {
        const baseY = floorToY(s.floor);
        const wy = baseY + 2.38;
        const { mountX, mountZ, rotY } = resolveSconceMount(floorGrid, s.x, s.z);
        const fwdX = Math.sin(rotY);
        const fwdZ = Math.cos(rotY);

        const sconceGlb = cloneSconceGlb(s.color);
        let glowX = s.x * cs;
        let glowZ = s.z * cs;
        if (sconceGlb) {
          sconceGlb.position.set(mountX, wy - 0.16, mountZ);
          sconceGlb.rotation.y = rotY;
          targetGroup.add(sconceGlb);
          glowX = mountX + fwdX * 0.21;
          glowZ = mountZ + fwdZ * 0.21;
        } else {
          const wx = s.x * cs;
          const wz = s.z * cs;
          dummy.position.set(wx, wy - 0.12, wz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bracketMats.push(dummy.matrix.clone());

          dummy.position.set(wx, wy, wz);
          dummy.updateMatrix();
          if (s.color === 'amber') amberBulbMats.push(dummy.matrix.clone());
          else coldBulbMats.push(dummy.matrix.clone());
        }

        dummy.position.set(mountX + fwdX * 0.35, baseY + 0.017, mountZ + fwdZ * 0.35);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (s.color === 'amber') warmPoolMats.push(dummy.matrix.clone());
        else coolPoolMats.push(dummy.matrix.clone());

        const glow = new THREE.Sprite(s.color === 'amber' ? amberGlowMat : coldGlowMat);
        glow.position.set(glowX, wy - 0.02, glowZ);
        glow.scale.set(0.72, 0.72, 1);
        targetGroup.add(glow);

        this.sconceBulbMeshes.push({
          glow,
          floor: s.floor,
          x: glowX,
          y: wy,
          z: glowZ,
          phase: s.phase,
          color: s.color,
          intensity: s.intensity,
        });
      });

      const addSconceIM = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]) => {
        if (mats.length === 0) return;
        const im = new THREE.InstancedMesh(geo, mat, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        targetGroup.add(im);
      };
      addSconceIM(bracketGeo, sconceBaseMat, bracketMats);
      addSconceIM(bulbGeo, amberBulbMat, amberBulbMats);
      addSconceIM(bulbGeo, coldBulbMat, coldBulbMats);
      addSconceIM(poolGeo, warmPoolMat, warmPoolMats);
      addSconceIM(poolGeo, coolPoolMat, coolPoolMats);
    }
  }

  private buildFixtures(world: WorldState): void {
    const cs = CELL_SIZE;
    world.fixtures.forEach((f) => {
      if (f.type === 'exit_door') return;
      const mesh = createFixtureMesh(f.type, f.opened, this.textures, f.uid, f.sectionsOpened);
      mesh.position.set(f.x * cs, floorToY(f.floor), f.z * cs);
      mesh.rotation.y = f.rotationY;
      this.floorDyn[f.floor].add(mesh);
      this.fixtureMeshes.set(f.uid, mesh);
    });
  }

  private buildNoiseTraps(world: WorldState): void {
    const cs = CELL_SIZE;
    world.noiseTraps.forEach((trap) => {
      const group = createFallingCansMesh();
      group.position.set(trap.x * cs, floorToY(trap.floor), trap.z * cs);
      this.floorDyn[trap.floor].add(group);
      this.trapMeshes.set(trap.uid, { group, scatterProgress: trap.triggered ? 1 : 0 });
    });
  }

  private buildBearTraps(world: WorldState): void {
    const cs = CELL_SIZE;
    world.bearTraps.forEach((trap) => {
      const group = createBearTrapMesh();
      group.position.set(trap.x * cs, floorToY(trap.floor), trap.z * cs);
      this.floorDyn[trap.floor].add(group);
      this.bearTrapMeshes.set(trap.uid, { group, snapProgress: trap.armed ? 0 : 1 });
    });
  }

  private buildCandles(world: WorldState): void {
    const cs = CELL_SIZE;
    world.candles.forEach((c) => {
      const { group, flame, halo } = createCandleMesh(c.lit);
      const wx = c.x * cs;
      const wy = floorToY(c.floor) + c.yOffset;
      const wz = c.z * cs;
      group.position.set(wx, wy, wz);
      this.floorDyn[c.floor].add(group);
      this.candleMeshes.set(c.uid, { group, flame, halo, floor: c.floor, x: wx, y: wy + 0.3, z: wz });
    });
  }

  private buildWallCodeClue(world: WorldState): void {
    if (this.wallCodeMesh) {
      this.wallCodeMesh.parent?.remove(this.wallCodeMesh);
      this.wallCodeMesh.geometry.dispose();
      const mat = this.wallCodeMesh.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.wallCodeMesh = null;
    }
    const wc = world.wallCodeClue;
    if (!wc) return;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Subtle dark smudge / chalk backing so digits stay readable against wallpaper, stone, or wood
      const grad = ctx.createRadialGradient(256, 128, 18, 256, 128, 210);
      grad.addColorStop(0, 'rgba(14, 11, 9, 0.72)');
      grad.addColorStop(1, 'rgba(14, 11, 9, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      // Eerie scratched chalk/paint border marks
      ctx.strokeStyle = 'rgba(218, 200, 165, 0.32)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(56, 54);
      ctx.lineTo(454, 48);
      ctx.moveTo(62, 208);
      ctx.lineTo(448, 214);
      ctx.stroke();

      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillStyle = 'rgba(215, 192, 152, 0.85)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DOOR CODE', 256, 76);

      // Scrawled slightly crooked 4-digit horror code
      ctx.font = 'bold 116px "Courier New", monospace';
      const digits = world.exitDoorCode.split('');
      digits.forEach((d, idx) => {
        const dx = 112 + idx * 96;
        const dy = 152 + ((idx % 2 === 0 ? -1 : 1) * 4);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate((idx - 1.5) * 0.035);
        ctx.fillStyle = 'rgba(120, 18, 16, 0.78)';
        ctx.fillText(d, 3, 4);
        ctx.fillStyle = 'rgba(242, 224, 188, 0.94)';
        ctx.fillText(d, 0, 0);
        ctx.restore();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.9,
      metalness: 0.0,
      emissive: new THREE.Color(0x2d2419),
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.48), mat);
    const cs = CELL_SIZE;
    mesh.position.set(wc.x * cs, floorToY(wc.floor) + 1.48, wc.z * cs);
    mesh.rotation.y = wc.rotY;
    this.floorArch[wc.floor].add(mesh);
    this.wallCodeMesh = mesh;
  }

  private buildItems(world: WorldState): void {
    const cs = CELL_SIZE;
    world.items.forEach((it) => {
      const mesh = createItemMesh(it.itemId, false);
      mesh.position.set(it.x * cs, floorToY(it.floor) + (it.yOffset ?? 0), it.z * cs);
      mesh.rotation.y = it.bobSeed * 1.7 + 0.55;
      mesh.visible = !it.hiddenIn && it.uid !== world.player.heldItemUid;
      this.floorDyn[it.floor].add(mesh);
      this.itemMeshes.set(it.uid, { group: mesh, itemId: it.itemId });
    });
  }

  private syncHeldViewModel(itemId: ItemId | null): void {
    if (itemId === this.currentViewItemId) return;
    if (this.currentViewMesh) {
      this.viewModelRoot.remove(this.currentViewMesh);
      this.currentViewMesh = null;
    }
    this.currentViewItemId = itemId;
    if (itemId) {
      const vm = createItemMesh(itemId, true);
      if (itemId === 'gun') {
        vm.scale.setScalar(1.08);
        vm.rotation.set(0.06, -0.06, 0.02);
        vm.position.set(0.01, 0.03, -0.03);
      } else if (itemId === 'hammer') {
        // Grip lower wooden shaft inside right fist; forged steel head & curved claw framed clearly forward!
        vm.scale.setScalar(0.94);
        vm.rotation.set(-0.22, 0.62, 0.14);
        vm.position.set(0.0, 0.04, -0.01);
      } else if (itemId.includes('key')) {
        // Classic pinch presentation matching reference brass key silhouette!
        vm.scale.setScalar(0.86);
        vm.rotation.set(0.32, 0.45, 0.65);
        vm.position.set(-0.02, 0.04, -0.02);
      } else {
        vm.scale.setScalar(0.76);
        vm.rotation.set(-0.32, -0.25, 0.22);
        vm.position.set(0.0, 0.01, -0.02);
      }
      this.viewModelRoot.add(vm);
      this.currentViewMesh = vm;
      this.viewSwingTimer = 0.22;
    }
  }

  public render(world: WorldState, timeSec: number): void {
    if (this.disposed || this.contextLost) return;
    if (!this.archBuilt) this.syncWorld(world);

    const cs = CELL_SIZE;
    const fh = FLOOR_HEIGHT;
    const p = world.player;
    const dt = Math.min(0.08, Math.max(0.001, this.lastRenderSec > 0 ? timeSec - this.lastRenderSec : 0.016));
    this.lastRenderSec = timeSec;
    const csState = world.cutscene;
    const csProgress = csState.duration > 0 ? Math.min(1, csState.timer / csState.duration) : 0;

    // 1. Camera transform: real-time 3D Cutscenes (wake / caught / die) + smooth hiding & crouch transitions
    let camX = p.x * cs;
    let camY = p.y + 1.66;
    let camZ = p.z * cs;

    const inJumpscareCam = csState.kind === 'caught' || csState.kind === 'die';
    const inEscapeCam = csState.kind === 'escape';
    // Smart 4-floor culling: cuts fragments & draw calls when away from stair shafts/atrium
    const nearStair01 = p.x >= 8.5 && p.x <= 12.5 && p.z >= 3.0 && p.z <= 9.5;
    const nearStair12OrAtrium = p.x >= 5.0 && p.x <= 12.8 && p.z >= 3.0 && p.z <= 12.8;
    const nearStair23 = p.x >= 9.0 && p.x <= 13.5 && p.z >= 3.0 && p.z <= 10.0;
    const showF0 = inJumpscareCam || p.floor === BASEMENT_FLOOR || (p.floor === GROUND_FLOOR && nearStair01);
    const showF1 =
      inJumpscareCam ||
      inEscapeCam ||
      p.floor === GROUND_FLOOR ||
      (p.floor === BASEMENT_FLOOR && nearStair01) ||
      (p.floor === UPPER_FLOOR && nearStair12OrAtrium);
    const showF2 =
      inJumpscareCam ||
      p.floor === UPPER_FLOOR ||
      (p.floor === GROUND_FLOOR && nearStair12OrAtrium) ||
      (p.floor === ATTIC_FLOOR && nearStair23);
    const showF3 = inJumpscareCam || p.floor === ATTIC_FLOOR || (p.floor === UPPER_FLOOR && nearStair23);

    this.floorArch[0].visible = showF0;
    this.floorDyn[0].visible = showF0;
    this.floorArch[1].visible = showF1;
    this.floorDyn[1].visible = showF1;
    this.floorArch[2].visible = showF2;
    this.floorDyn[2].visible = showF2;
    this.floorArch[3].visible = showF3;
    this.floorDyn[3].visible = showF3;
    if (this.exteriorBackdrop) this.exteriorBackdrop.visible = inEscapeCam || (p.floor === GROUND_FLOOR && p.z > 9.5);

    if (csState.kind === 'wake') {
      const t = csProgress; // 0 -> 1 over 2.55s
      const standEase = t < 0.35 ? 0 : Math.pow((t - 0.35) / 0.65, 2) * (3 - 2 * ((t - 0.35) / 0.65));
      const masterBed = world.fixtures.find((f) => f.uid === 'bed_master');
      const bedX = (masterBed?.x ?? 4.38) * cs;
      const bedY = floorToY(UPPER_FLOOR) + 1.18;
      const bedZ = ((masterBed?.z ?? 12.5) - 0.32) * cs;
      const endX = p.x * cs;
      const endY = p.y + 1.66;
      const endZ = p.z * cs;
      camX = THREE.MathUtils.lerp(bedX, endX, standEase);
      camY = THREE.MathUtils.lerp(bedY, endY, standEase) + Math.sin(standEase * Math.PI) * 0.1;
      camZ = THREE.MathUtils.lerp(bedZ, endZ, standEase);

      const roll = THREE.MathUtils.lerp(-0.48, 0, Math.min(1, t * 1.45));
      this._camUp.set(Math.sin(roll), Math.cos(roll), 0).normalize();
      this.camera.up.copy(this._camUp);
      this.camera.position.set(camX, camY, camZ);
      const lookYaw = THREE.MathUtils.lerp(-Math.PI * 0.58, p.angle, standEase);
      const lookPitch = THREE.MathUtils.lerp(0.12, p.pitch, standEase);
      this._lookTarget.set(
        camX + Math.cos(lookYaw) * Math.cos(lookPitch),
        camY + Math.sin(lookPitch),
        camZ + Math.sin(lookYaw) * Math.cos(lookPitch)
      );
      this.camera.lookAt(this._lookTarget);
      this.smoothCamX = camX;
      this.smoothCamY = camY;
      this.smoothCamZ = camZ;
      this.smoothCamRoll = roll;
    } else if (csState.kind === 'caught' || csState.kind === 'die') {
      const t = csProgress;
      // Impact fall after rolling pin slams (t > 0.48)
      const fall = t < 0.48 ? 0 : Math.min(1, (t - 0.48) / 0.38);
      const fallEase = fall * fall;
      const shakeAmt = t >= 0.4 && t <= 0.65 ? (1 - (t - 0.4) / 0.25) * 0.14 : 0.015;
      camX = p.x * cs + Math.sin(timeSec * 64) * shakeAmt;
      camZ = p.z * cs + Math.cos(timeSec * 58) * shakeAmt;
      camY = THREE.MathUtils.lerp(p.y + 1.62, p.y + 0.36, fallEase) + Math.cos(timeSec * 52) * shakeAmt;

      const roll = THREE.MathUtils.lerp(0, 1.05, fallEase);
      this._camUp.set(Math.sin(roll), Math.cos(roll), 0).normalize();
      this.camera.up.copy(this._camUp);
      this.camera.position.set(camX, camY, camZ);

      // Lock gaze right onto Granny's looming face!
      this._lookTarget.set(
        camX + Math.cos(p.angle) * 1.05,
        THREE.MathUtils.lerp(p.y + 1.72, p.y + 1.68, fallEase),
        camZ + Math.sin(p.angle) * 1.05
      );
      this.camera.lookAt(this._lookTarget);
      this.smoothCamX = camX;
      this.smoothCamY = camY;
      this.smoothCamZ = camZ;
      this.smoothCamRoll = roll;
    } else if (csState.kind === 'escape') {
      // Dramatic real-time escape cutscene: step out the front exit door into moonlit night & glance back at Granny!
      const t = csProgress;
      const walkOut = Math.min(1, t / 0.56);
      const easeOut = walkOut * walkOut * (3 - 2 * walkOut);
      const startZ = (EXIT_DOOR_Z - 0.8) * cs;
      const endZ = (MAP_HEIGHT + 4.8) * cs;
      const groundBase = floorToY(GROUND_FLOOR);
      camX = EXIT_CENTER_X * cs + Math.sin(walkOut * Math.PI * 3.5) * 0.14;
      camZ = THREE.MathUtils.lerp(startZ, endZ, easeOut);
      camY = groundBase + 1.62 + Math.abs(Math.sin(walkOut * Math.PI * 4)) * 0.08;

      // Turn head back over shoulder (t = 0.52..0.82), then face the open moonlit road ahead
      const lookBackAmt =
        t < 0.5 ? 0 : t < 0.64 ? (t - 0.5) / 0.14 : t < 0.8 ? 1 : Math.max(0, 1 - (t - 0.8) / 0.18);
      const lookYaw = THREE.MathUtils.lerp(Math.PI / 2, -Math.PI / 2, lookBackAmt * lookBackAmt * (3 - 2 * lookBackAmt));
      this._camUp.set(0, 1, 0);
      this.camera.up.copy(this._camUp);
      this.camera.position.set(camX, camY, camZ);
      this._lookTarget.set(camX + Math.cos(lookYaw) * 6.0, camY - 0.04, camZ + Math.sin(lookYaw) * 6.0);
      this.camera.lookAt(this._lookTarget);
      this.smoothCamX = camX;
      this.smoothCamY = camY;
      this.smoothCamZ = camZ;
      this.smoothCamRoll = 0;
    } else {
      // Determine real-life target camera height & subtle head roll for hiding spots!
      const hideFix = p.hidingInFixtureUid
        ? world.fixtures.find((f) => f.uid === p.hidingInFixtureUid) ?? null
        : null;
      const inCrawlTile = world.floors[p.floor]?.[Math.floor(p.z)]?.[Math.floor(p.x)] === 13;
      let targetX = p.x * cs;
      let targetZ = p.z * cs;
      let targetEyeOffset = p.crouching ? 0.84 : 1.66;
      let targetRoll = 0;

      if (hideFix) {
        const floorGrid = world.floors[hideFix.floor];
        const clampOutwardStep = (ox: number, oz: number, dirX: number, dirZ: number, desiredMeters: number): [number, number] => {
          let safeDist = 0;
          for (let d = 0.25; d <= desiredMeters; d += 0.12) {
            const tx = ox + (dirX * d) / cs;
            const tz = oz + (dirZ * d) / cs;
            const ix = Math.floor(tx);
            const iz = Math.floor(tz);
            const tile = floorGrid?.[iz]?.[ix];
            if (tile === 0 || tile === 13 || tile === 11) {
              safeDist = d;
            } else {
              break;
            }
          }
          return [
            (ox + (dirX * safeDist) / cs) * cs,
            (oz + (dirZ * safeDist) / cs) * cs,
          ];
        };

        if (hideFix.type === 'bed') {
          const isSofa = hideFix.uid.includes('sofa') || hideFix.uid.includes('settee');
          targetEyeOffset = isSofa ? 0.44 : 0.24;
          targetRoll = Math.sin(timeSec * 1.15) * 0.018;
          // Push camera cleanly past bed/sofa skirt lip (1.18m beds / 0.96m sofas) so zero rail or headboard blocks sight!
          const [cx, cz] = clampOutwardStep(hideFix.x, hideFix.z, Math.cos(p.angle), Math.sin(p.angle), isSofa ? 0.96 : 1.18);
          targetX = cx;
          targetZ = cz;
        } else if (hideFix.type === 'table') {
          targetEyeOffset = 0.48;
          targetRoll = Math.sin(timeSec * 1.25) * 0.016;
          const [cx, cz] = clampOutwardStep(hideFix.x, hideFix.z, Math.cos(p.angle), Math.sin(p.angle), 0.78);
          targetX = cx;
          targetZ = cz;
        } else {
          targetEyeOffset = 1.48;
          targetRoll = Math.sin(timeSec * 1.0) * 0.009;
          const [cx, cz] = clampOutwardStep(
            hideFix.x,
            hideFix.z,
            Math.sin(hideFix.rotationY),
            Math.cos(hideFix.rotationY),
            0.94
          );
          targetX = cx;
          targetZ = cz;
        }
      }

      if (!this.camSmoothInit) {
        this.smoothCamX = targetX;
        this.smoothCamY = p.y + targetEyeOffset;
        this.smoothCamZ = targetZ;
        this.smoothCamRoll = targetRoll;
        this.camSmoothInit = true;
      }

      const moveK = hideFix ? 1 - Math.exp(-15 * dt) : 1 - Math.exp(-22 * dt);
      this.smoothCamX += (targetX - this.smoothCamX) * moveK;
      this.smoothCamZ += (targetZ - this.smoothCamZ) * moveK;
      this.smoothCamY += (p.y + targetEyeOffset - this.smoothCamY) * (1 - Math.exp(-24 * dt));
      if (inCrawlTile) {
        // Hard-prevent camera eye poking up into low tunnel header during rapid crouch-walk!
        this.smoothCamY = Math.min(this.smoothCamY, p.y + 0.88);
      }
      this.smoothCamRoll += (targetRoll - this.smoothCamRoll) * (1 - Math.exp(-10 * dt));

      const bobY = hideFix
        ? Math.sin(timeSec * 1.4) * 0.008
        : Math.sin(p.bobPhase) * (inCrawlTile ? 0.014 : p.crouching ? 0.022 : 0.038);
      const bobX = hideFix || inCrawlTile ? 0 : Math.cos(p.bobPhase * 0.5) * (p.crouching ? 0.006 : 0.018);
      const shakeAmt = inCrawlTile ? 0 : p.screenShake * 0.09;
      const shakeX = shakeAmt > 0.002 ? Math.sin(timeSec * 52) * shakeAmt : 0;
      const shakeY = shakeAmt > 0.002 ? Math.cos(timeSec * 46) * shakeAmt : 0;

      camX = this.smoothCamX + Math.sin(p.angle) * bobX + shakeX;
      camZ = this.smoothCamZ - Math.cos(p.angle) * bobX;
      camY = this.smoothCamY + bobY + shakeY;

      this._camUp.set(Math.sin(this.smoothCamRoll), Math.cos(this.smoothCamRoll), 0).normalize();
      this.camera.up.copy(this._camUp);
      this.camera.position.set(camX, camY, camZ);
      const cosP = Math.cos(p.pitch);
      const sinP = Math.sin(p.pitch);
      this._lookTarget.set(
        camX + Math.cos(p.angle) * cosP,
        camY + sinP,
        camZ + Math.sin(p.angle) * cosP
      );
      this.camera.lookAt(this._lookTarget);
    }

    // Zero-upload dust mote drift
    if (this.dustPoints) {
      this.dustPoints.position.set(
        camX + Math.sin(timeSec * 0.18) * 0.6,
        camY + Math.cos(timeSec * 0.15) * 0.3,
        camZ + Math.cos(timeSec * 0.16) * 0.6
      );
      this.dustPoints.rotation.y = timeSec * 0.025;
    }

    // Gentle sway on Attic hanging wires & ticking Grandfather Clocks
    for (let i = 0; i < this.hangingWires.length; i++) {
      this.hangingWires[i].rotation.z = Math.sin(timeSec * 1.4 + i * 1.1) * 0.08;
    }
    const pendSwing = Math.sin(timeSec * Math.PI) * 0.075;
    for (let i = 0; i < this.clockPendulums.length; i++) {
      this.clockPendulums[i].position.x = pendSwing;
    }

    // Focused directional survival-horror torch beam + close bounce spill!
    const forceFlash = csState.kind === 'caught' || csState.kind === 'die';
    const flareBoost = p.flareFlash * 1.4;
    const beamActive = true;
    const isHiding = Boolean(p.hidingInFixtureUid && !inJumpscareCam && !inEscapeCam);
    this.hemiLight.intensity = this.baseHemiIntensity + flareBoost * 0.6;
    this.flashlight.intensity = this.flashlightBaseIntensity * (isHiding ? 0.42 : 1.0) + flareBoost * 10;
    this.flashlightSpill.intensity = this.flashlightBaseIntensity * (isHiding ? 0.22 : 0.16) + flareBoost * 2.2;
    this.flashlightBeamMesh.visible = beamActive && !p.hidingInFixtureUid;
    this.flashlightBeamMat.uniforms.uOpacity.value = forceFlash ? 0.26 : 0.18;
    this.flashlightBeamMat.uniforms.uTime.value = timeSec;

    // Bright eye-adaptation bounce light while hiding under beds, tables, or inside wardrobes so the room is unmistakably clear!
    const hidingFixObj = isHiding ? world.fixtures.find((f) => f.uid === p.hidingInFixtureUid) ?? null : null;
    this.underBedLight.visible = Boolean(hidingFixObj);
    if (hidingFixObj) {
      this.underBedLight.position.set(camX + Math.cos(p.angle) * 0.75, camY + 0.22, camZ + Math.sin(p.angle) * 0.75);
      this.underBedLight.intensity = hidingFixObj.type === 'wardrobe' ? 5.2 : 9.2;
    } else {
      this.underBedLight.intensity = 0;
    }

    // Throttled flickering PointLights for nearby sconces
    this.renderFrameCounter += 1;
    if (this.currentQuality !== 'low' && this.sconceBulbMeshes.length > 0 && this.renderFrameCounter % 4 === 0) {
      this._sconceDistIdx.length = 0;
      for (let i = 0; i < this.sconceBulbMeshes.length; i++) {
        const s = this.sconceBulbMeshes[i];
        const dx = s.x - camX;
        const dy = (s.y - camY) * 1.8;
        const dz = s.z - camZ;
        this._sconceDistIdx.push({ dist: dx * dx + dy * dy + dz * dz, idx: i });
      }
      this._sconceDistIdx.sort((a, b) => a.dist - b.dist);
      const activeLights = this.currentQuality === 'high' ? this.sconceLights.length : Math.min(2, this.sconceLights.length);
      for (let k = 0; k < this.sconceLights.length; k++) {
        const pl = this.sconceLights[k];
        const entry = k < activeLights ? this._sconceDistIdx[k] : undefined;
        if (!entry || entry.dist > 140) {
          pl.visible = false;
          pl.intensity = 0;
          continue;
        }
        const s = this.sconceBulbMeshes[entry.idx];
        const flick = 0.86 + Math.sin(timeSec * 8.4 + s.phase) * 0.1 + Math.sin(timeSec * 19.3 + s.phase * 2) * 0.04;
        pl.visible = true;
        pl.color.setHex(s.color === 'amber' ? 0xffb466 : 0x99c4f2);
        pl.position.set(s.x, s.y - 0.15, s.z);
        pl.intensity = s.intensity * 2.8 * flick;
      }
    }

    // Update interactive mansion candles (flames + flickering warm PointLights that brighten rooms when lit!)
    if (this.candleMeshes.size > 0) {
      this._candleDistIdx.length = 0;
      for (let i = 0; i < world.candles.length; i++) {
        const c = world.candles[i];
        const rec = this.candleMeshes.get(c.uid);
        if (!rec) continue;
        rec.flame.visible = c.lit;
        rec.halo.visible = c.lit;
        if (c.lit) {
          const cf = 0.88 + Math.sin(timeSec * 11.2 + i * 2.1) * 0.08 + Math.sin(timeSec * 23.7 + i) * 0.04;
          rec.flame.scale.set(1, cf, 1);
          rec.halo.scale.setScalar(0.92 + cf * 0.14);
          const dx = rec.x - camX;
          const dy = (rec.y - camY) * 1.6;
          const dz = rec.z - camZ;
          this._candleDistIdx.push({ dist: dx * dx + dy * dy + dz * dz, uid: c.uid });
        }
      }
      this._candleDistIdx.sort((a, b) => a.dist - b.dist);
      for (let k = 0; k < this.candleLights.length; k++) {
        const cl = this.candleLights[k];
        const entry = this._candleDistIdx[k];
        if (!entry || entry.dist > 220) {
          cl.visible = false;
          cl.intensity = 0;
          continue;
        }
        const rec = this.candleMeshes.get(entry.uid)!;
        const flick = 0.86 + Math.sin(timeSec * 10.6 + k * 1.9) * 0.1 + Math.sin(timeSec * 21.4 + k) * 0.04;
        cl.visible = true;
        cl.position.set(rec.x, rec.y + 0.14, rec.z);
        cl.intensity = 15.5 * flick;
      }
    }

    // 3. Animate hinged doors & sliding Study secret bookcase!
    for (const key in world.doors) {
      const d = world.doors[key];
      const pivotObj = this.doorPivots.get(key);
      if (!pivotObj) continue;
      if (pivotObj.isSecretBookcase) {
        pivotObj.group.position.x = pivotObj.basePos.x - d.openAmount * cs * 0.92;
      } else {
        const swing = d.openAmount * (Math.PI * 0.48);
        pivotObj.group.rotation.y = pivotObj.baseRotY - swing;
      }
    }

    // 4. Falling Cans Noise Trap animation
    for (const trap of world.noiseTraps) {
      const rec = this.trapMeshes.get(trap.uid);
      if (!rec) continue;
      const target = trap.triggered ? 1 : 0;
      rec.scatterProgress += (target - rec.scatterProgress) * 0.16;
      if (rec.scatterProgress > 0.005) {
        rec.group.children.forEach((child) => {
          const orig = child.userData.origPos as THREE.Vector3 | undefined;
          const off = child.userData.scatterOffset as THREE.Vector3 | undefined;
          if (!orig || !off) return;
          child.position.lerpVectors(orig, off, rec.scatterProgress);
          child.rotation.z = rec.scatterProgress * (Math.PI * 0.5);
        });
      }
    }

    // 4b. Rusty Bear Trap jaw snap animations
    for (const trap of world.bearTraps) {
      const rec = this.bearTrapMeshes.get(trap.uid);
      if (!rec) continue;
      const targetSnap = trap.armed ? 0 : 1;
      rec.snapProgress += (targetSnap - rec.snapProgress) * 0.35;
      const jL = rec.group.getObjectByName('jaw_left');
      const jR = rec.group.getObjectByName('jaw_right');
      if (jL) jL.rotation.x = rec.snapProgress * 1.28;
      if (jR) jR.rotation.x = -rec.snapProgress * 1.28;
    }

    // 5. Front Exit Door lock assembly
    this.exitDoorRig?.updateLocks(world.locks, timeSec);

    // 6. Opened fixture lids/doors + wider wardrobe hiding peek + bigger drawer slide + dig spot toggle
    for (const f of world.fixtures) {
      const mesh = this.fixtureMeshes.get(f.uid);
      if (!mesh) continue;
      if (f.type === 'wardrobe') {
        const rightDoor = mesh.getObjectByName('wardrobe_door_right');
        if (rightDoor) {
          const targetRot = p.hidingInFixtureUid === f.uid ? 0.82 : 0.17;
          rightDoor.rotation.y += (targetRot - rightDoor.rotation.y) * 0.18;
        }
        continue;
      }
      if (f.type === 'drawer_cabinet') {
        const sections = getDrawerSections(f);
        for (let sec = 0; sec < 3; sec++) {
          const tray = mesh.getObjectByName(`drawer_tray_${sec}`);
          if (tray) {
            const targetZ = sections[sec] ? 0.34 : 0.0;
            tray.position.z += (targetZ - tray.position.z) * 0.22;
          }
        }
        continue;
      }
      if (f.type === 'dig_spot') {
        const unopenedGroup = mesh.getObjectByName('dig_unopened');
        const openedGroup = mesh.getObjectByName('dig_opened');
        if (unopenedGroup) unopenedGroup.visible = !f.opened;
        if (openedGroup) openedGroup.visible = f.opened;
        continue;
      }
      if (!f.opened) continue;
      const lid = mesh.getObjectByName('container_lid');
      if (lid) {
        if (f.type === 'safe') {
          lid.rotation.y += (-1.45 - lid.rotation.y) * 0.15;
          lid.position.x += (-0.36 - lid.position.x) * 0.15;
          lid.position.z += (0.58 - lid.position.z) * 0.15;
        } else if (f.type === 'crate') {
          lid.rotation.x += (1.15 - lid.rotation.x) * 0.15;
          lid.position.y += (0.42 - lid.position.y) * 0.15;
          lid.position.z += (0.64 - lid.position.z) * 0.15;
        } else if (f.type === 'chest') {
          if (lid.userData.isGlbHinge) {
            lid.rotation.x += (-1.62 - lid.rotation.x) * 0.16;
          } else {
            lid.rotation.x += (-1.25 - lid.rotation.x) * 0.15;
            lid.position.y += (0.78 - lid.position.y) * 0.15;
            lid.position.z += (-0.34 - lid.position.z) * 0.15;
          }
        }
      }
    }

    // 7. Grounded collectible items (sync floor parent & tray height when inside open drawers)
    const aliveIds = new Set<string>();
    for (const it of world.items) {
      aliveIds.add(it.uid);
      const rec = this.itemMeshes.get(it.uid);
      if (!rec) continue;
      const targetParent = this.floorDyn[it.floor];
      if (rec.group.parent !== targetParent) targetParent.add(rec.group);
      const visible = !it.hiddenIn && it.uid !== p.heldItemUid;
      rec.group.visible = visible;
      if (visible) {
        let renderX = it.x * cs;
        let renderZ = it.z * cs;
        let trayElevation = 0;
        let inDrawerRot: number | null = null;
        const sectionHeights = [0.82, 0.52, 0.22] as const;
        if (it.yOffset === undefined) {
          for (const f of world.fixtures) {
            if (f.type !== 'drawer_cabinet' || !f.opened || f.floor !== it.floor) continue;
            const trayX = f.x + Math.sin(f.rotationY) * DRAWER_TRAY_OFFSET;
            const trayZ = f.z + Math.cos(f.rotationY) * DRAWER_TRAY_OFFSET;
            if (Math.hypot(it.x - trayX, it.z - trayZ) < 0.38) {
              const sec = (it.hiddenSection === 0 || it.hiddenSection === 1 || it.hiddenSection === 2 ? it.hiddenSection : 1) as 0 | 1 | 2;
              const fixMesh = this.fixtureMeshes.get(f.uid);
              const trayObj = fixMesh?.getObjectByName(`drawer_tray_${sec}`);
              const liveLocalZ = (trayObj ? trayObj.position.z : 0.34) + 0.11;
              renderX = f.x * cs + Math.sin(f.rotationY) * liveLocalZ;
              renderZ = f.z * cs + Math.cos(f.rotationY) * liveLocalZ;
              trayElevation = sectionHeights[sec];
              inDrawerRot = f.rotationY + Math.PI / 2;
              break;
            }
          }
        }
        rec.group.position.set(renderX, floorToY(it.floor) + (inDrawerRot !== null ? trayElevation : it.yOffset ?? 0), renderZ);
        rec.group.rotation.y = inDrawerRot !== null ? inDrawerRot : it.bobSeed * 1.7 + 0.55;
        rec.group.scale.setScalar(inDrawerRot !== null ? 0.84 : 1.0);
      }
    }
    this.itemMeshes.forEach((rec, uid) => {
      if (!aliveIds.has(uid)) {
        rec.group.parent?.remove(rec.group);
        this.itemMeshes.delete(uid);
      }
    });

    // Dual first-person hand sway (left hand grips flashlight unless hiding/cutscene; right hand rises smoothly when holding an item!)
    const inCutscene = csState.kind !== 'none';
    const handsVisible = !p.hidingInFixtureUid && !inCutscene;
    const heldItem = p.heldItemUid ? world.items.find((i) => i.uid === p.heldItemUid) : null;
    const showRightHand = Boolean(heldItem && handsVisible);
    this.syncHeldViewModel(showRightHand && heldItem ? heldItem.itemId : null);
    this.viewSwingTimer = Math.max(0, this.viewSwingTimer - dt);
    const targetRightShow = showRightHand ? 1 : 0;
    this.rightHandShowAmt += (targetRightShow - this.rightHandShowAmt) * (1 - Math.exp(-16 * dt));
    const swingLift = Math.sin((this.viewSwingTimer / 0.22) * Math.PI) * 0.035;
    const gunRecoilAmt = heldItem?.itemId === 'gun' ? p.gunRecoil : 0;
    if (this.currentViewMesh && heldItem?.itemId === 'gun') {
      this.currentViewMesh.rotation.x = 0.06 + gunRecoilAmt * 0.42;
      this.currentViewMesh.position.z = -0.03 + gunRecoilAmt * 0.065;
    }
    this.dualFpHandsRig.update({
      visible: handsVisible,
      timeSec,
      bobPhase: p.bobPhase,
      screenShake: Math.max(p.screenShake, gunRecoilAmt * 0.4),
      rightHandShowAmt: this.rightHandShowAmt,
      swingLift: swingLift + gunRecoilAmt * 0.02,
    });
    if (handsVisible) {
      this.dualFpHandsRig.getTorchLensCameraPos(this._flashPos);
      this.flashlightBeamMesh.position.copy(this._flashPos);
      this._beamDir.subVectors(this.flashlightTarget.position, this._flashPos).normalize();
      this.flashlightBeamMesh.quaternion.setFromUnitVectors(this._beamFwdZ, this._beamDir);
    }

    // 8. Realistic Granny sculpted rig: silky smoothing, caught/die lunge, OR menacing doorway silhouette during Escape!
    const e = world.entity;
    const inJumpscare = csState.kind === 'caught' || csState.kind === 'die';
    const inEscapeGranny = csState.kind === 'escape' && world.settings.entityEnabled;
    this.entityRig.root.visible =
      inJumpscare || inEscapeGranny || (world.settings.entityEnabled && e.mode !== 'disabled' && e.mode !== 'stunned');
    if (this.entityRig.root.visible) {
      if (inEscapeGranny) {
        this.entityRig.root.position.set(EXIT_CENTER_X * cs, floorToY(GROUND_FLOOR), (EXIT_DOOR_Z - 0.2) * cs);
        this.entityRig.root.rotation.y = 0; // Facing South out the open front door watching you flee!
        this.entityRig.head.rotation.y = 0;
        this.entityRig.update('search', timeSec, timeSec * 1.2);
      } else if (inJumpscare) {
        const lungeDist = THREE.MathUtils.lerp(1.22, 0.94, Math.min(1, csProgress * 2.4));
        this._cutPos.set(
          p.x * cs + Math.cos(p.angle) * lungeDist,
          p.y,
          p.z * cs + Math.sin(p.angle) * lungeDist
        );
        this.entityRig.root.position.copy(this._cutPos);
        this.entityRig.root.rotation.y = Math.atan2(p.x * cs - this._cutPos.x, p.z * cs - this._cutPos.z);
        this.entityRig.update(e.mode, timeSec, this.entityStepPhase, {
          kind: csState.kind as 'caught' | 'die',
          progress: csProgress,
        });
      } else {
        const tx = e.x * cs;
        const tz = e.z * cs;
        const targetYaw = Math.atan2(e.dirX, e.dirZ);
        if (!this.entitySmoothInit) {
          this.smoothEntityX = tx;
          this.smoothEntityZ = tz;
          this.smoothEntityY = getFloorHeightAt(e.x, e.z, e.floor);
          this.smoothEntityYaw = targetYaw;
          this.entitySmoothInit = true;
        }
        const posK = 1 - Math.exp(-12 * dt);
        this.smoothEntityX += (tx - this.smoothEntityX) * posK;
        this.smoothEntityZ += (tz - this.smoothEntityZ) * posK;
        // Exact floor/stair surface height so Granny never lags vertically or appears to float!
        this.smoothEntityY = getFloorHeightAt(this.smoothEntityX / cs, this.smoothEntityZ / cs, e.floor);

        let yawDiff = targetYaw - this.smoothEntityYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.smoothEntityYaw += yawDiff * (1 - Math.exp(-7.5 * dt));

        this.entityRig.root.position.set(this.smoothEntityX, this.smoothEntityY, this.smoothEntityZ);
        this.entityRig.root.rotation.y = this.smoothEntityYaw;

        let desiredHeadYaw = 0;
        if (e.mode === 'chase' || e.mode === 'telegraph' || e.mode === 'investigate') {
          const toPlayerYaw = Math.atan2(p.x - e.x, p.z - e.z);
          let delta = toPlayerYaw - this.smoothEntityYaw;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          desiredHeadYaw = Math.max(-0.85, Math.min(0.85, delta));
        }
        this.smoothHeadYaw += (desiredHeadYaw - this.smoothHeadYaw) * (1 - Math.exp(-9 * dt));
        this.entityRig.head.rotation.y = this.smoothHeadYaw;

        // Match Granny's stepping cadence to her realistic slower ground speed (no ice-skating!)
        const gaitSpeed = e.mode === 'chase' || e.mode === 'telegraph' ? 4.8 : e.mode === 'investigate' ? 3.4 : 2.2;
        this.entityStepPhase += dt * gaitSpeed;
        this.entityRig.update(e.mode, timeSec, this.entityStepPhase);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if (!m.userData?.shared) m.dispose();
          });
        } else if (!mesh.material.userData?.shared) {
          mesh.material.dispose();
        }
      }
    });
    this.manorEnvMap?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}

export function afterDraw(gl: WebGLRenderingContext | WebGL2RenderingContext, cb: () => void): () => void {
  let cancelled = false;
  let rafId = 0;
  let timerId = 0;

  const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  if (!isGL2) {
    timerId = window.setTimeout(() => {
      if (!cancelled) rafId = requestAnimationFrame(cb);
    }, 85);
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }

  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    if (cancelled) {
      if (sync) gl.deleteSync(sync);
      return;
    }
    if (!sync) {
      timerId = window.setTimeout(() => {
        if (!cancelled) rafId = requestAnimationFrame(cb);
      }, 85);
      return;
    }
    const status = gl.clientWaitSync(sync, 0, 0);
    if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED || status === gl.WAIT_FAILED) {
      gl.deleteSync(sync);
      timerId = window.setTimeout(() => {
        if (!cancelled) rafId = requestAnimationFrame(cb);
      }, 85);
    } else {
      rafId = requestAnimationFrame(poll);
    }
  };
  rafId = requestAnimationFrame(poll);

  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (timerId) clearTimeout(timerId);
  };
}
