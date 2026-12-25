import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

THREE.Cache.enabled = true;

export interface PbrTextureSet {
  color: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

export interface MansionPbrTexturePack {
  courtyardDirt?: PbrTextureSet;
  planks?: PbrTextureSet;
  metalRust?: PbrTextureSet;
  metalSteel?: PbrTextureSet;
  oakVeneerCol?: THREE.Texture;
  peelingWall?: PbrTextureSet;
  oldBoards?: PbrTextureSet;
  seamlessWood?: PbrTextureSet;
}

interface LoadedGlbTemplates {
  baseballBat: THREE.Group | null;
  boltCutters: THREE.Group | null;
  rustedSpade: THREE.Group | null;
  woodenBookshelf: THREE.Group | null;
  chandelier: THREE.Group | null;
  gothicBed: THREE.Group | null;
  bookSet: THREE.Group | null;
  sofa: THREE.Group | null;
  oldSofa: THREE.Group | null;
  woodenTable: THREE.Group | null;
  wallSconce: THREE.Group | null;
  woodenStool: THREE.Group | null;
  grannyGhost: { scene: THREE.Group; animations: THREE.AnimationClip[] } | null;
  fpHands: THREE.Group | null;
  wheelchair: THREE.Group | null;
  padlock: THREE.Group | null;
  oldLock: THREE.Group | null;
  rustyDoorLock: THREE.Group | null;
  keypadLock: THREE.Group | null;
  keypadDoorLock: THREE.Group | null;
  tinCan: THREE.Group | null;
  vintageLighter: THREE.Group | null;
  servicePistol: THREE.Group | null;
  sledgehammer: THREE.Group | null;
  rustyCrowbar: THREE.Group | null;
  oldKey: THREE.Group | null;
  keyKeychain: THREE.Group | null;
  towerKey: THREE.Group | null;
  wardrobeAntique: THREE.Group | null;
  doorWoodenOld: THREE.Group | null;
  plasticTorch: THREE.Group | null;
  metalToolChest: THREE.Group | null;
}

const templates: LoadedGlbTemplates = {
  baseballBat: null,
  boltCutters: null,
  rustedSpade: null,
  woodenBookshelf: null,
  chandelier: null,
  gothicBed: null,
  bookSet: null,
  sofa: null,
  oldSofa: null,
  woodenTable: null,
  wallSconce: null,
  woodenStool: null,
  grannyGhost: null,
  fpHands: null,
  wheelchair: null,
  padlock: null,
  oldLock: null,
  rustyDoorLock: null,
  keypadLock: null,
  keypadDoorLock: null,
  tinCan: null,
  vintageLighter: null,
  servicePistol: null,
  sledgehammer: null,
  rustyCrowbar: null,
  oldKey: null,
  keyKeychain: null,
  towerKey: null,
  wardrobeAntique: null,
  doorWoodenOld: null,
  plasticTorch: null,
  metalToolChest: null,
};

const pbrPack: MansionPbrTexturePack = {};
let criticalPromise: Promise<void> | null = null;
let loadPromise: Promise<void> | null = null;
let allAssetsFinished = false;
const allReadyListeners = new Set<() => void>();

export function onAllGlbAssetsReady(cb: () => void): () => void {
  if (allAssetsFinished) {
    cb();
    return () => undefined;
  }
  allReadyListeners.add(cb);
  return () => {
    allReadyListeners.delete(cb);
  };
}

function markSharedMaterialsAndTextures(root: THREE.Object3D, opts?: {
  colorMultiply?: number;
  roughnessAdd?: number;
  envMapIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  emissiveGlassHex?: number;
  emissiveGlassIntensity?: number;
  emissiveBulbHex?: number;
  emissiveBulbIntensity?: number;
}): void {
  const mul = opts?.colorMultiply ?? 0.84;
  const rAdd = opts?.roughnessAdd ?? 0;
  const envI = opts?.envMapIntensity ?? 0.72;
  root.traverse((obj) => {
    obj.userData.shared = true;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (opts?.castShadow !== undefined) mesh.castShadow = opts.castShadow;
    if (opts?.receiveShadow !== undefined) mesh.receiveShadow = opts.receiveShadow;
    if (mesh.geometry) {
      mesh.geometry.userData.shared = true;
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      m.userData.shared = true;
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.envMapIntensity = envI;
        if (mul !== 1.0 && std.color) {
          std.color.multiplyScalar(mul);
        }
        if (rAdd !== 0) {
          std.roughness = Math.min(0.98, Math.max(0.25, std.roughness + rAdd));
        }
        const mName = (std.name || '').toLowerCase();
        if (opts?.emissiveGlassHex !== undefined && /glass|shade/.test(mName)) {
          std.emissive = new THREE.Color(opts.emissiveGlassHex);
          std.emissiveIntensity = opts.emissiveGlassIntensity ?? 1.05;
        }
        if (opts?.emissiveBulbHex !== undefined && /bulb|filament|emit|lamp/.test(mName)) {
          std.emissive = new THREE.Color(opts.emissiveBulbHex);
          std.emissiveIntensity = opts.emissiveBulbIntensity ?? 1.45;
        }
        const texKeys: Array<keyof THREE.MeshStandardMaterial> = [
          'map',
          'normalMap',
          'roughnessMap',
          'metalnessMap',
          'aoMap',
          'emissiveMap',
          'bumpMap',
        ];
        for (const k of texKeys) {
          const tex = std[k] as THREE.Texture | null | undefined;
          if (tex && (tex as THREE.Texture).isTexture) {
            tex.userData.shared = true;
            tex.anisotropy = 8;
          }
        }
        std.needsUpdate = true;
      }
    }
  });
}

function centerAndGroundGroup(scene: THREE.Group, alignMode: 'floor' | 'ceiling' | 'center'): THREE.Group {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    const wrap = new THREE.Group();
    const offsetY =
      alignMode === 'floor'
        ? -box.min.y
        : alignMode === 'ceiling'
        ? -box.max.y
        : -center.y;
    scene.position.set(-center.x, offsetY, -center.z);
    wrap.add(scene);
    wrap.updateMatrixWorld(true);
    return wrap;
  }
  return scene;
}

function normalizeAndGroundGroup(
  scene: THREE.Group,
  targetHeight: number,
  alignMode: 'floor' | 'ceiling' | 'center'
): THREE.Group {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = size.y > 0.0001 ? targetHeight / size.y : 1;
    const offsetY =
      alignMode === 'floor'
        ? -box.min.y * scale
        : alignMode === 'ceiling'
        ? -box.max.y * scale
        : -center.y * scale;
    const wrap = new THREE.Group();
    scene.scale.multiplyScalar(scale);
    scene.position.set(-center.x * scale, offsetY, -center.z * scale);
    wrap.add(scene);
    wrap.updateMatrixWorld(true);
    return wrap;
  }
  return scene;
}

function loadGltfWithAnimsSafe(
  loader: GLTFLoader,
  url: string
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> {
  return new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }),
      undefined,
      () => resolve(null)
    );
  });
}

function loadGltfSafe(loader: GLTFLoader, url: string): Promise<THREE.Group | null> {
  return loadGltfWithAnimsSafe(loader, url).then((res) => (res ? res.scene : null));
}

function loadTextureSafe(
  loader: THREE.TextureLoader,
  url: string,
  colorSpace: THREE.ColorSpace,
  repeatX = 1,
  repeatY = 1
): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = colorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 8;
        tex.userData.shared = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

async function loadPbrSet(
  loader: THREE.TextureLoader,
  base: string,
  repeatX = 1,
  repeatY = 1
): Promise<PbrTextureSet | undefined> {
  const [color, normal, roughness] = await Promise.all([
    loadTextureSafe(loader, `/assets/textures/${base}_col.jpg`, THREE.SRGBColorSpace, repeatX, repeatY),
    loadTextureSafe(loader, `/assets/textures/${base}_nrm.jpg`, THREE.NoColorSpace, repeatX, repeatY),
    loadTextureSafe(loader, `/assets/textures/${base}_rough.jpg`, THREE.NoColorSpace, repeatX, repeatY),
  ]);
  if (!color || !normal || !roughness) return undefined;
  return { color, normal, roughness };
}

export function preloadCriticalGlbAssets(): Promise<void> {
  if (criticalPromise) return criticalPromise;

  const gltfLoader = new GLTFLoader();
  criticalPromise = Promise.all([
    loadGltfWithAnimsSafe(gltfLoader, '/assets/models/granny_ghost.glb').then((res) => {
      if (!res) return;
      const { scene, animations } = res;
      scene.traverse((obj) => {
        obj.userData.shared = true;
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.geometry) mesh.geometry.userData.shared = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          m.userData.shared = true;
          const std = m as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) {
            std.envMapIntensity = 0.34;
            if (std.color) std.color.multiplyScalar(0.92);
            std.metalness = Math.min(0.18, std.metalness ?? 0.1);
            std.roughness = Math.min(0.94, Math.max(0.45, std.roughness));
            const mName = (std.name || '').toLowerCase();
            if (mName.includes('hair')) {
              std.transparent = false;
              std.alphaTest = 0.24;
              std.opacity = 1.0;
              std.depthWrite = true;
              std.side = THREE.DoubleSide;
            } else if (mName.includes('dress')) {
              std.transparent = false;
              std.alphaTest = 0.2;
              std.opacity = 1.0;
              std.depthWrite = true;
              std.side = THREE.DoubleSide;
            }
            std.needsUpdate = true;
          }
        }
      });
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const targetHeight = 1.78;
      const scale = size.y > 0.01 ? targetHeight / size.y : 0.41;
      const wrap = new THREE.Group();
      scene.scale.multiplyScalar(scale);
      scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      wrap.add(scene);
      wrap.updateMatrixWorld(true);
      templates.grannyGhost = { scene: wrap, animations };
    }),
    loadGltfSafe(gltfLoader, '/assets/models/fp_hands.glb').then((scene) => {
      if (!scene) return;
      const skinMat = new THREE.MeshStandardMaterial({
        color: 0x9b7965,
        roughness: 0.78,
        metalness: 0.02,
        emissive: 0x100b09,
        emissiveIntensity: 0.12,
        envMapIntensity: 0.16,
        side: THREE.DoubleSide,
      });
      skinMat.userData.shared = true;
      const nailMat = new THREE.MeshStandardMaterial({
        color: 0x8a7567,
        roughness: 0.48,
        metalness: 0.02,
        emissive: 0x0c0908,
        emissiveIntensity: 0.08,
        envMapIntensity: 0.18,
        side: THREE.DoubleSide,
      });
      nailMat.userData.shared = true;
      scene.traverse((obj) => {
        obj.userData.shared = true;
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (mesh.geometry) mesh.geometry.userData.shared = true;
        const isNailMesh = obj.name === 'Object_8' || /Skin_0$/i.test(mesh.name || '');
        mesh.material = isNailMesh ? nailMat : skinMat;
      });
      const wrap = new THREE.Group();
      scene.rotation.y = Math.PI;
      scene.scale.setScalar(0.01);
      wrap.add(scene);
      wrap.updateMatrixWorld(true);
      templates.fpHands = wrap;
    }),
    loadGltfSafe(gltfLoader, '/assets/models/baseball_bat.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.74, envMapIntensity: 0.45, castShadow: true });
      templates.baseballBat = scene;
    }),
  ]).then(() => undefined);

  return criticalPromise;
}

export function preloadMansionGlbAssets(): Promise<void> {
  if (loadPromise) return loadPromise;

  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  loadPromise = Promise.all([
    preloadCriticalGlbAssets(),
    loadGltfSafe(gltfLoader, '/assets/models/bolt_cutters.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.86, envMapIntensity: 0.55, castShadow: false });
      templates.boltCutters = scene;
    }),
    loadGltfSafe(gltfLoader, '/assets/models/rusted_spade.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.84, envMapIntensity: 0.52, castShadow: false });
      templates.rustedSpade = scene;
    }),
    loadGltfSafe(gltfLoader, '/assets/models/wooden_bookshelf.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.72,
        envMapIntensity: 0.36,
        castShadow: true,
        receiveShadow: true,
      });
      templates.woodenBookshelf = centerAndGroundGroup(scene, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/chandelier_03/Chandelier_03_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.65,
        roughnessAdd: 0.08,
        envMapIntensity: 0.55,
        castShadow: false,
        emissiveGlassHex: 0xc97b2b,
        emissiveGlassIntensity: 0.55,
      });
      templates.chandelier = centerAndGroundGroup(scene, 'ceiling');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/gothic_bed_01/GothicBed_01_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.72,
        roughnessAdd: 0.06,
        envMapIntensity: 0.62,
        castShadow: true,
        receiveShadow: true,
      });
      templates.gothicBed = centerAndGroundGroup(scene, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/book_encyclopedia_set_01/book_encyclopedia_set_01_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.88,
        envMapIntensity: 0.68,
        castShadow: false,
        receiveShadow: true,
      });
      templates.bookSet = centerAndGroundGroup(scene, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/sofa_03/sofa_03_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.78,
        roughnessAdd: 0.04,
        envMapIntensity: 0.62,
        castShadow: true,
        receiveShadow: true,
      });
      templates.sofa = centerAndGroundGroup(scene, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/wooden_table_03/WoodenTable_03_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.76,
        envMapIntensity: 0.68,
        castShadow: true,
        receiveShadow: true,
      });
      templates.woodenTable = centerAndGroundGroup(scene, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/wall_sconce/industrial_wall_sconce_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.78,
        envMapIntensity: 0.42,
        castShadow: false,
        emissiveBulbHex: 0xffa652,
        emissiveBulbIntensity: 0.82,
      });
      templates.wallSconce = scene;
    }),
    loadGltfSafe(gltfLoader, '/assets/models/wooden_stool/wooden_stool_01_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.72,
        envMapIntensity: 0.35,
        castShadow: true,
        receiveShadow: true,
      });
      templates.woodenStool = centerAndGroundGroup(scene, 'floor');
    }),
    loadPbrSet(texLoader, 'courtyard_dirt', 1.6, 1.6).then((set) => {
      pbrPack.courtyardDirt = set;
    }),
    loadPbrSet(texLoader, 'planks', 1.35, 1.35).then((set) => {
      pbrPack.planks = set;
    }),
    loadPbrSet(texLoader, 'metal_rust', 1.2, 1.2).then((set) => {
      pbrPack.metalRust = set;
    }),
    loadPbrSet(texLoader, 'metal_steel', 1.2, 1.2).then((set) => {
      pbrPack.metalSteel = set;
    }),
    loadTextureSafe(texLoader, '/assets/textures/oak_veneer_col.jpg', THREE.SRGBColorSpace, 1.4, 1.4).then((tex) => {
      if (tex) pbrPack.oakVeneerCol = tex;
    }),
    loadPbrSet(texLoader, 'peeling_wall', 1, 1).then((set) => {
      pbrPack.peelingWall = set;
    }),
    loadPbrSet(texLoader, 'old_boards', 1.25, 1.25).then((set) => {
      pbrPack.oldBoards = set;
    }),
    loadPbrSet(texLoader, 'seamless_wood', 1.35, 1.35).then((set) => {
      pbrPack.seamlessWood = set;
    }),
    loadGltfSafe(gltfLoader, '/assets/models/horror_wheelchair.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.72,
        roughnessAdd: 0.1,
        envMapIntensity: 0.32,
        castShadow: true,
        receiveShadow: true,
      });
      templates.wheelchair = normalizeAndGroundGroup(scene, 0.98, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/horror_padlock.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.76,
        envMapIntensity: 0.4,
        castShadow: false,
        receiveShadow: false,
      });
      templates.padlock = normalizeAndGroundGroup(scene, 0.24, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/horror_cans.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, {
        colorMultiply: 0.86,
        envMapIntensity: 0.5,
        castShadow: true,
        receiveShadow: true,
      });
      templates.tinCan = normalizeAndGroundGroup(scene, 0.16, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/vintage_lighter/vintage_lighter_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.95, envMapIntensity: 0.78, castShadow: false });
      templates.vintageLighter = normalizeAndGroundGroup(scene, 0.14, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/service_pistol.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.92, envMapIntensity: 0.75, castShadow: false });
      templates.servicePistol = normalizeAndGroundGroup(scene, 0.2, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/sledgehammer_01/sledgehammer_01_4k.gltf').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.88, envMapIntensity: 0.65, castShadow: false });
      templates.sledgehammer = normalizeAndGroundGroup(scene, 0.46, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/rusty_crowbar.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.92, envMapIntensity: 0.65, castShadow: false });
      templates.rustyCrowbar = normalizeAndGroundGroup(scene, 0.56, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/old_key.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.95, envMapIntensity: 0.75, castShadow: false });
      templates.oldKey = normalizeAndGroundGroup(scene, 0.26, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/key_keychain.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.95, envMapIntensity: 0.78, castShadow: false });
      templates.keyKeychain = normalizeAndGroundGroup(scene, 0.26, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/tower_key.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.95, envMapIntensity: 0.75, castShadow: false });
      templates.towerKey = normalizeAndGroundGroup(scene, 0.26, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/wardrobe_antique.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.78, envMapIntensity: 0.5, castShadow: true, receiveShadow: true });
      templates.wardrobeAntique = normalizeAndGroundGroup(scene, 2.15, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/old_sofas.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.82, envMapIntensity: 0.55, castShadow: true, receiveShadow: true });
      templates.oldSofa = normalizeAndGroundGroup(scene, 0.86, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/door_wooden_old.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.82, envMapIntensity: 0.45, castShadow: true, receiveShadow: true });
      templates.doorWoodenOld = normalizeAndGroundGroup(scene, 2.18, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/plastic_torch.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.9, envMapIntensity: 0.65, castShadow: false });
      templates.plasticTorch = normalizeAndGroundGroup(scene, 0.28, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/metal_tool_chest.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.84, envMapIntensity: 0.58, castShadow: true, receiveShadow: true });
      templates.metalToolChest = normalizeAndGroundGroup(scene, 0.68, 'floor');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/old_lock.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.9, envMapIntensity: 0.72, castShadow: false });
      templates.oldLock = normalizeAndGroundGroup(scene, 0.24, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/rusty_door_lock.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.9, envMapIntensity: 0.72, castShadow: false });
      templates.rustyDoorLock = normalizeAndGroundGroup(scene, 0.26, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/models/keypad_lock.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.9, envMapIntensity: 0.65, castShadow: false });
      templates.keypadLock = normalizeAndGroundGroup(scene, 0.36, 'center');
    }),
    loadGltfSafe(gltfLoader, '/assets/imported/cc0_-_keypad_door_lock.glb').then((scene) => {
      if (!scene) return;
      markSharedMaterialsAndTextures(scene, { colorMultiply: 0.94, envMapIntensity: 0.72, castShadow: false });
      templates.keypadDoorLock = normalizeAndGroundGroup(scene, 0.42, 'center');
    }),
  ]).then(() => {
    allAssetsFinished = true;
    allReadyListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore listener failure
      }
    });
  });

  return loadPromise;
}

function cloneGroupSafe(src: THREE.Group | null): THREE.Group | null {
  return src ? src.clone(true) : null;
}

export function cloneBatGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.baseballBat);
}

export function cloneCuttersGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.boltCutters);
}

export function cloneSpadeGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.rustedSpade);
}

export function cloneBookshelfGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.woodenBookshelf);
}

export function cloneChandelierGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.chandelier);
}

export function cloneGothicBedGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.gothicBed);
}

export function cloneBooksGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.bookSet);
}

export function cloneSofaGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.sofa);
}

export function cloneWoodenTableGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.woodenTable);
}

export function cloneSconceGlb(color: 'amber' | 'cold' = 'amber'): THREE.Group | null {
  const clone = cloneGroupSafe(templates.wallSconce);
  if (!clone) return null;
  if (color === 'cold') {
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats = mats.map((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std?.isMeshStandardMaterial && /bulb|filament|emit|lamp/i.test(std.name || '')) {
          const cMat = std.clone();
          cMat.emissive = new THREE.Color(0x9bc4f0);
          cMat.emissiveIntensity = 1.25;
          return cMat;
        }
        return m;
      });
      mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
    });
  }
  return clone;
}

export function cloneStoolGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.woodenStool);
}

export function cloneGhostGlb(): { group: THREE.Group; animations: THREE.AnimationClip[] } | null {
  if (!templates.grannyGhost) return null;
  const group = SkeletonUtils.clone(templates.grannyGhost.scene) as THREE.Group;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.frustumCulled = false;
  });
  return { group, animations: templates.grannyGhost.animations };
}

export function cloneFpHandsGlb(): THREE.Group | null {
  if (!templates.fpHands) return null;
  const group = SkeletonUtils.clone(templates.fpHands) as THREE.Group;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.frustumCulled = false;
  });
  return group;
}

export function cloneWheelchairGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.wheelchair);
}

export function clonePadlockGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.padlock);
}

export function cloneCanGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.tinCan);
}

export function cloneLighterGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.vintageLighter);
}

export function clonePistolGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.servicePistol);
}

export function cloneSledgehammerGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.sledgehammer);
}

export function cloneCrowbarGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.rustyCrowbar);
}

export function cloneOldKeyGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.oldKey);
}

export function cloneKeychainGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.keyKeychain);
}

export function cloneTowerKeyGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.towerKey);
}

export function cloneWardrobeGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.wardrobeAntique);
}

export function cloneOldSofaGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.oldSofa);
}

export function cloneOldDoorGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.doorWoodenOld);
}

export function cloneTorchGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.plasticTorch);
}

export function cloneToolChestGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.metalToolChest);
}

export function cloneOldLockGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.oldLock);
}

export function cloneRustyDoorLockGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.rustyDoorLock);
}

export function cloneKeypadLockGlb(): THREE.Group | null {
  return cloneGroupSafe(templates.keypadDoorLock ?? templates.keypadLock);
}

export function getPbrTexturePack(): MansionPbrTexturePack {
  return pbrPack;
}
