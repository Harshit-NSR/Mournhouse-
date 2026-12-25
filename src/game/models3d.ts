import * as THREE from 'three';
import { EntityMode, ItemId, LockStatus } from './types';
import { TextureBundle } from './textures3d';
import type { DecorPropKind } from './map';
import {
  cloneBatGlb,
  cloneBooksGlb,
  cloneBookshelfGlb,
  cloneCanGlb,
  cloneChandelierGlb,
  cloneCrowbarGlb,
  cloneCuttersGlb,
  cloneGhostGlb,
  cloneGothicBedGlb,
  cloneKeychainGlb,
  cloneKeypadLockGlb,
  cloneLighterGlb,
  cloneOldDoorGlb,
  cloneOldKeyGlb,
  cloneOldLockGlb,
  cloneOldSofaGlb,
  clonePadlockGlb,
  clonePistolGlb,
  cloneRustyDoorLockGlb,
  cloneSledgehammerGlb,
  cloneSofaGlb,
  cloneSpadeGlb,
  cloneStoolGlb,
  cloneToolChestGlb,
  cloneTorchGlb,
  cloneTowerKeyGlb,
  cloneWardrobeGlb,
  cloneWheelchairGlb,
  cloneWoodenTableGlb,
  getPbrTexturePack,
} from './glbAssets';
export type { DecorPropKind };

function makeShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getContactShadow(radius: number): THREE.Mesh {
  if (!sharedShadowTex) sharedShadowTex = makeShadowTex();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  return m;
}

export interface GovernessRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  usesGlbGhost: boolean;
  update: (
    mode: EntityMode,
    timeSec: number,
    stepPhase: number,
    cutsceneOverride?: { kind: 'caught' | 'die'; progress: number }
  ) => void;
}

// Modern survival-horror sculpted Granny:
// Cohesive vertex-displaced gaunt skull/jaw/cheekbones/brow ridge, deeply recessed obsidian eye sockets
// with eerie pale milky-cataract pupils (no glowing cartoon orbs!), layered wispy swept hair strands + low messy bun,
// hunched tattered charcoal-olive dress with hanging torn hem strips, frayed dark shawl, tapered bony limbs,
// clawed hands, and a dark weathered iron-banded nail-studded wooden bat!
function getGrannyClothTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#25221f';
    ctx.fillRect(0, 0, 256, 256);
    // Woven mourning cloth vertical grime folds & crosshatch threads
    for (let x = 0; x < 256; x += 2) {
      const shade = 26 + Math.sin(x * 0.22) * 10 + (Math.random() * 10 - 5);
      ctx.fillStyle = `rgb(${shade + 2},${shade},${shade - 2})`;
      ctx.fillRect(x, 0, 2, 256);
    }
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = `rgba(12,10,9,${0.18 + Math.random() * 0.14})`;
      ctx.fillRect(0, y, 256, 1);
    }
    // Mottled mildew grime & subtle dried crimson spatter patches
    for (let i = 0; i < 45; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      const r = 8 + Math.random() * 26;
      const g = ctx.createRadialGradient(px, py, 1, px, py, r);
      const isBlood = i % 7 === 0;
      g.addColorStop(0, isBlood ? 'rgba(65,12,14,0.42)' : 'rgba(10,9,8,0.48)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function getGrannySkinTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8b7e73';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle blotchy pale-ash & bruised vein shading (NO painted eyes/lips!)
    for (let i = 0; i < 90; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      const r = 6 + Math.random() * 24;
      const g = ctx.createRadialGradient(px, py, 1, px, py, r);
      const dark = i % 2 === 0;
      g.addColorStop(0, dark ? 'rgba(42,33,31,0.28)' : 'rgba(150,138,125,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // Fine elderly vertical skin creases & wrinkles
    ctx.strokeStyle = 'rgba(28,22,20,0.34)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 18, y + 6, x + (Math.random() - 0.5) * 28, y + (Math.random() - 0.5) * 14);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGovernessModel(textures?: TextureBundle): GovernessRig {
  const ghost = cloneGhostGlb();
  if (ghost) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    body.add(ghost.group);

    const skirtAoShadow = getContactShadow(0.64);
    skirtAoShadow.position.y = 0.008;
    (skirtAoShadow.material as THREE.MeshBasicMaterial).opacity = 0.88;
    root.add(skirtAoShadow);

    const head = new THREE.Group();
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xc93036,
      emissive: 0xb81a20,
      emissiveIntensity: 0.0,
      roughness: 0.15,
      transparent: true,
      opacity: 0.0,
    });

    const headBone = ghost.group.getObjectByName('Head_06') ?? null;
    const handRBone = ghost.group.getObjectByName('Hand_R_030') ?? null;

    if (headBone) {
      ghost.group.updateMatrixWorld(true);
      const hScale = new THREE.Vector3(1, 1, 1);
      headBone.getWorldScale(hScale);
      const invH = 1 / Math.max(0.05, hScale.y);
      const eyeGroup = new THREE.Group();
      eyeGroup.scale.setScalar(invH);
      for (const sx of [-0.036, 0.036]) {
        const ember = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), eyeMat);
        ember.position.set(sx, 0.11, 0.088);
        eyeGroup.add(ember);
      }
      headBone.add(eyeGroup);
    }

    if (handRBone) {
      ghost.group.updateMatrixWorld(true);
      const bScale = new THREE.Vector3(1, 1, 1);
      handRBone.getWorldScale(bScale);
      const invS = 1 / Math.max(0.05, bScale.y);
      const batMount = new THREE.Group();
      batMount.scale.setScalar(invS);
      batMount.position.set(0, 0.14 * invS, 0.04 * invS);
      batMount.rotation.set(Math.PI * 0.45, 0.15, -0.25);
      const batGlb = cloneBatGlb();
      if (batGlb) {
        batGlb.scale.setScalar(1.06);
        batMount.add(batGlb);
      } else {
        const club = new THREE.Mesh(
          new THREE.CylinderGeometry(0.038, 0.018, 0.72, 10),
          new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.78 })
        );
        club.position.y = 0.24;
        batMount.add(club);
      }
      handRBone.add(batMount);
    }

    const mixer = new THREE.AnimationMixer(ghost.group);
    const findClip = (re: RegExp) => ghost.animations.find((c) => re.test(c.name) && c.duration > 0.05);
    // Avoid broken 0-second "Stalking 1" pose clip; use real animated clips for every state
    const stalkClip = findClip(/Stalking 2/i) ?? findClip(/Stalking 3/i) ?? ghost.animations.find((c) => c.duration > 0.05) ?? ghost.animations[0];
    const investClip = findClip(/Stalking 2/i) ?? stalkClip;
    const searchClip = findClip(/Stalking 3/i) ?? stalkClip;
    const chaseClip = findClip(/Chasing/i) ?? stalkClip;

    const stalkAction = stalkClip ? mixer.clipAction(stalkClip) : null;
    const investAction = investClip ? mixer.clipAction(investClip) : null;
    const searchAction = searchClip ? mixer.clipAction(searchClip) : null;
    const chaseAction = chaseClip ? mixer.clipAction(chaseClip) : null;

    let currentAction: THREE.AnimationAction | null = stalkAction;
    currentAction?.reset().play();

    const switchAction = (next: THREE.AnimationAction | null, fadeSec = 0.28) => {
      if (!next || next === currentAction) return;
      next.enabled = true;
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (currentAction) {
        currentAction.crossFadeTo(next, fadeSec, false);
      }
      currentAction = next;
    };

    let lastUpdateSec = -1;
    let prevHeadYawOffset = 0;
    const update = (
      mode: EntityMode,
      timeSec: number,
      _stepPhase: number,
      cutsceneOverride?: { kind: 'caught' | 'die'; progress: number }
    ) => {
      const dt = lastUpdateSec >= 0 ? Math.min(0.08, Math.max(0.001, timeSec - lastUpdateSec)) : 0.016;
      lastUpdateSec = timeSec;

      if (headBone) headBone.rotation.y -= prevHeadYawOffset;
      prevHeadYawOffset = 0;

      if (cutsceneOverride) {
        switchAction(chaseAction, 0.12);
        if (currentAction) currentAction.timeScale = 1.48;
        mixer.update(dt);
        const pr = cutsceneOverride.progress;
        body.position.set(0, 0, pr < 0.48 ? 0.14 : 0.06);
        body.rotation.set(0.06, Math.sin(timeSec * 14) * 0.05, Math.sin(timeSec * 10) * 0.04);
        eyeMat.opacity = 0.94;
        eyeMat.emissiveIntensity = 1.65;
        return;
      }

      if (mode === 'stunned') {
        switchAction(searchAction, 0.2);
        if (currentAction) currentAction.timeScale = 0.14;
        mixer.update(dt);
        body.position.set(0, -0.06, 0);
        body.rotation.set(0.22, 0, Math.sin(timeSec * 14) * 0.07);
        eyeMat.opacity = 0.18;
        eyeMat.emissiveIntensity = 0.28;
        return;
      }

      const chasing = mode === 'chase' || mode === 'telegraph';
      if (chasing) {
        switchAction(chaseAction, 0.22);
        if (currentAction) currentAction.timeScale = mode === 'telegraph' ? 1.32 : 1.18;
        body.rotation.set(0.08, 0, 0);
        eyeMat.opacity = 0.86;
        eyeMat.emissiveIntensity = 1.3 + Math.sin(timeSec * 14) * 0.35;
      } else if (mode === 'investigate') {
        switchAction(investAction, 0.28);
        if (currentAction) currentAction.timeScale = 1.02;
        body.rotation.set(0.03, 0, 0);
        eyeMat.opacity = 0.42;
        eyeMat.emissiveIntensity = 0.65;
      } else if (mode === 'search') {
        switchAction(searchAction, 0.32);
        if (currentAction) currentAction.timeScale = 0.78;
        body.rotation.set(0, 0, 0);
        eyeMat.opacity = 0.22;
        eyeMat.emissiveIntensity = 0.35;
      } else {
        switchAction(stalkAction, 0.32);
        if (currentAction) currentAction.timeScale = 0.92;
        body.rotation.set(0.02, 0, 0);
        eyeMat.opacity = 0.28;
        eyeMat.emissiveIntensity = 0.4;
      }
      body.position.set(0, 0, 0);

      mixer.update(dt);
      if (headBone) {
        prevHeadYawOffset = THREE.MathUtils.clamp(head.rotation.y * 0.45, -0.55, 0.55);
        headBone.rotation.y += prevHeadYawOffset;
      }
    };

    return { root, body, head, leftArm, rightArm, eyeMat, usesGlbGhost: true, update };
  }

  const root = new THREE.Group();

  const body = new THREE.Group();
  root.add(body);

  const clothTex = getGrannyClothTex();
  const skinTex = getGrannySkinTex();

  const dressMat = new THREE.MeshStandardMaterial({
    color: textures ? 0x5c584e : 0x2c2d27,
    map: textures?.grannyDress ?? clothTex,
    roughness: 0.96,
    metalness: 0.02,
    envMapIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const bodiceMat = new THREE.MeshStandardMaterial({
    color: 0x7c746c,
    map: clothTex,
    roughness: 0.97,
    metalness: 0.02,
    envMapIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  const cardiganMat = new THREE.MeshStandardMaterial({
    color: 0x6b5850,
    map: clothTex,
    roughness: 0.96,
    metalness: 0.02,
    envMapIntensity: 0.22,
    side: THREE.DoubleSide,
  });
  const ragMat = new THREE.MeshStandardMaterial({
    color: 0x54504a,
    map: clothTex,
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.16,
    side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x6d6158,
    map: skinTex,
    roughness: 0.84,
    metalness: 0.01,
    envMapIntensity: 0.24,
  });
  const skinDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b312d,
    map: skinTex,
    roughness: 0.92,
    envMapIntensity: 0.18,
  });
  // Weathered bloodless elderly skull skin (NO cartoon paint, won't blow out white at 1m!)
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0x71655c,
    map: skinTex,
    roughness: 0.86,
    metalness: 0.01,
    envMapIntensity: 0.22,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x55575b,
    roughness: 0.92,
    envMapIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  const hairDarkMat = new THREE.MeshStandardMaterial({
    color: 0x202124,
    roughness: 0.96,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });
  const slipperMat = new THREE.MeshStandardMaterial({
    color: 0x181311,
    roughness: 0.96,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x7b7164,
    map: clothTex,
    roughness: 0.97,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide,
  });
  // Eerie dead cataract eye glint (pale milky sheen in patrol, faint crimson flare when hunting)
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xbec8ca,
    emissive: 0x5f7478,
    emissiveIntensity: 0.42,
    roughness: 0.06,
    metalness: 0.12,
  });
  const irisCatchMat = new THREE.MeshBasicMaterial({ color: 0x070709 });

  // Ground contact AO beneath skirt (deep grounded occlusion so she never looks like she's floating!)
  const skirtAoShadow = getContactShadow(0.62);
  skirtAoShadow.position.y = 0.008;
  (skirtAoShadow.material as THREE.MeshBasicMaterial).opacity = 0.88;
  root.add(skirtAoShadow);

  const makeFootShadow = () => {
    const s = getContactShadow(0.18);
    s.scale.set(0.85, 1.45, 1);
    s.position.y = 0.014;
    (s.material as THREE.MeshBasicMaterial).opacity = 0.9;
    root.add(s);
    return s;
  };
  const leftFootShadow = makeFootShadow();
  const rightFootShadow = makeFootShadow();

  const sockMat = new THREE.MeshStandardMaterial({ color: 0x7e766a, roughness: 0.96 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.95 });
  const thighMat = new THREE.MeshStandardMaterial({ color: 0x292522, roughness: 0.95 });

  // Grounded 3-part legs: hip (0.78) -> thigh (0.38) -> calf (0.36) -> sole (0.04) = 0.000 exact floor kiss
  const makeLeg = (sx: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sx, 0.78, 0.0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.38, 10), thighMat);
    thigh.position.set(0, -0.19, 0);
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.38, 0);
    hipPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), skinDarkMat);
    kneePivot.add(kneeCap);

    const calfPts = [
      new THREE.Vector2(0.031, 0.0),
      new THREE.Vector2(0.038, 0.14),
      new THREE.Vector2(0.047, 0.28),
      new THREE.Vector2(0.045, 0.36),
    ];
    const calf = new THREE.Mesh(new THREE.LatheGeometry(calfPts, 10), skinMat);
    calf.position.set(0, -0.36, 0);
    calf.castShadow = true;
    kneePivot.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.036, 0.09, 10), sockMat);
    sock.position.set(0, -0.31, 0);
    kneePivot.add(sock);

    const footPivot = new THREE.Group();
    footPivot.position.set(0, -0.36, 0);
    kneePivot.add(footPivot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.235), soleMat);
    sole.position.set(0, -0.029, 0.055);
    footPivot.add(sole);

    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), slipperMat);
    upper.scale.set(0.86, 0.52, 2.0);
    upper.position.set(0, -0.006, 0.058);
    footPivot.add(upper);

    root.add(hipPivot);
    return { hipPivot, kneePivot, footPivot, baseX: sx };
  };
  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);

  // Tattered floor-skimming lower skirt terminating cleanly at the waist (y = 1.26) — zero hover gap!
  const skirtPts = [
    new THREE.Vector2(0.43, 0.002),
    new THREE.Vector2(0.41, 0.16),
    new THREE.Vector2(0.39, 0.30),
    new THREE.Vector2(0.33, 0.58),
    new THREE.Vector2(0.255, 0.9),
    new THREE.Vector2(0.185, 1.18),
    new THREE.Vector2(0.16, 1.26),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPts, 28);
  const posAttr = skirtGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const ang = Math.atan2(vz, vx);
    if (vy < 1.16) {
      const t = Math.max(0, 1 - (vy - 0.002) / 1.15);
      const pleat =
        1 +
        Math.sin(ang * 9) * 0.08 * t +
        Math.cos(ang * 5 + 0.7) * 0.05 * t +
        Math.sin(ang * 14) * 0.025 * t;
      posAttr.setX(i, vx * pleat);
      posAttr.setZ(i, vz * pleat * 0.88);
      if (vy < 0.22) {
        posAttr.setY(i, Math.max(0.002, vy + Math.sin(ang * 11) * 0.015 - Math.abs(Math.cos(ang * 7)) * 0.008));
      }
    } else {
      posAttr.setZ(i, vz * 0.78);
    }
  }
  skirtGeo.computeVertexNormals();
  const dress = new THREE.Mesh(skirtGeo, dressMat);
  dress.castShadow = true;
  dress.receiveShadow = true;
  body.add(dress);

  // Torn tattered skirt hem fringes skimming right down to the floorboards
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2 + (s % 2) * 0.12;
    const h = 0.2 + (s % 3) * 0.05;
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, h),
      s % 2 === 0 ? ragMat : dressMat
    );
    strip.position.set(Math.sin(a) * 0.43, 0.002 + h * 0.48, Math.cos(a) * 0.385);
    strip.rotation.y = a;
    strip.rotation.x = -0.14;
    body.add(strip);
  }

  // Filthy blood-stained tattered house apron draped flush along front skirt
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.32, 0.88, 16, 1, true, -Math.PI * 0.23, Math.PI * 0.46),
    apronMat
  );
  apron.position.set(0, 0.82, 0.042);
  body.add(apron);
  const stainPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x2f080a, roughness: 0.62, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  stainPatch.position.set(0.05, 0.68, 0.295);
  stainPatch.rotation.z = -0.16;
  stainPatch.rotation.x = -0.12;
  body.add(stainPatch);

  // Waist-up hunch pivot so forward crouch/tilt NEVER lifts the skirt hem off the floorboards!
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.12, 0);
  body.add(upperBody);

  // Dark rope belt cinching the skeletal waist
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.012, 6, 18), ragMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.04, 0.82, 1);
  belt.position.set(0, 0.12, 0.0);
  upperBody.add(belt);

  // Slim, gaunt, hunched skeletal torso (NO bloated egg/balloon silhouette!)
  const torsoPts = [
    new THREE.Vector2(0.165, -0.06),
    new THREE.Vector2(0.145, 0.12),
    new THREE.Vector2(0.165, 0.32),
    new THREE.Vector2(0.182, 0.50),
    new THREE.Vector2(0.132, 0.59),
    new THREE.Vector2(0.068, 0.63),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.scale(1.12, 1, 0.76);
  const torsoMesh = new THREE.Mesh(torsoGeo, bodiceMat);
  torsoMesh.position.set(0, 0, -0.02);
  torsoMesh.rotation.x = 0.14; // sinister lean without clipping into chin
  upperBody.add(torsoMesh);

  // Tightly draped moth-eaten charcoal shawl wrapping shoulders & hiding arm sockets organically
  const shawlGeo = new THREE.CylinderGeometry(0.115, 0.275, 0.36, 22, 1, true);
  const sPos = shawlGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    const vz = sPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    if (vy < 0) {
      sPos.setY(i, vy - Math.abs(Math.sin(ang * 4 + 0.5)) * 0.12);
    }
    sPos.setX(i, vx * 1.14);
    sPos.setZ(i, vz * 0.72);
  }
  shawlGeo.computeVertexNormals();
  const shawl = new THREE.Mesh(shawlGeo, ragMat);
  shawl.position.set(0, 0.43, 0.0);
  shawl.rotation.x = 0.14;
  upperBody.add(shawl);

  // Front worn shawl brooch pin & dark fitted collar sealing tube top cleanly around neck
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.088, 0.022, 8, 16),
    ragMat
  );
  collarRing.rotation.x = Math.PI / 2 + 0.14;
  collarRing.position.set(0, 0.59, 0.022);
  upperBody.add(collarRing);
  const brooch = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.022, 0),
    new THREE.MeshStandardMaterial({ color: 0x6b5835, metalness: 0.78, roughness: 0.38 })
  );
  brooch.scale.set(1.1, 0.85, 0.45);
  brooch.position.set(0, 0.51, 0.165);
  upperBody.add(brooch);

  // High ragged cardigan lapel strips + dark bone buttons
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.36, 0.024), cardiganMat);
    lapel.position.set(side * 0.09, 0.26, 0.155);
    lapel.rotation.y = side * 0.25;
    lapel.rotation.x = 0.12;
    lapel.rotation.z = side * -0.06;
    upperBody.add(lapel);
    for (let bi = 0; bi < 3; bi++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 6), buttonMat);
      btn.position.set(side * 0.06, 0.32 - bi * 0.095, 0.168);
      upperBody.add(btn);
    }
  }

  // Long forward-jutting gaunt sinewy neck + sternocleidomastoid tendons
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.064, 0.25, 12), skinDarkMat);
  neck.position.set(0, 0.67, 0.062);
  neck.rotation.x = 0.28;
  upperBody.add(neck);
  for (const side of [-1, 1]) {
    const tendon = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.23, 5), skinMat);
    tendon.position.set(side * 0.024, 0.66, 0.088);
    tendon.rotation.x = 0.26;
    tendon.rotation.z = side * -0.14;
    upperBody.add(tendon);
  }

  // Cohesive vertex-sculpted gaunt horror skull (clean dark-shaded dead skin, NO cartoon paint!)
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0.12);
  upperBody.add(head);

  const headGeo = new THREE.SphereGeometry(0.148, 28, 24);
  const hPos = headGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);

    // Narrow gaunt elongated cranium & sharp elderly jaw
    y *= 1.22;
    const jawT = Math.max(0, -y / 0.18);
    x *= 0.84 - jawT * 0.25;
    z *= 1.04;

    if (z > 0.015) {
      const ax = Math.abs(x);
      // Deep sunken orbital sockets
      const eyeDist = Math.hypot(ax - 0.044, y - 0.02);
      if (eyeDist < 0.042) {
        const d = 1 - eyeDist / 0.042;
        z -= d * d * 0.052;
      }
      // Sharp furrowed angry brow ridge
      if (y > 0.042 && y < 0.082 && ax < 0.085) {
        const bt = 1 - Math.abs(y - 0.058) / 0.024;
        const slope = 0.01 + (1 - ax / 0.085) * 0.018;
        z += Math.max(0, bt) * slope;
      }
      // Sharp gaunt cheekbones
      const cheekDist = Math.hypot(ax - 0.064, y + 0.018);
      if (cheekDist < 0.04) {
        z += (1 - cheekDist / 0.04) * 0.022;
      }
      // Deeply hollowed skeletal lower cheeks
      const hollowDist = Math.hypot(ax - 0.054, y + 0.072);
      if (hollowDist < 0.045) {
        const hd = 1 - hollowDist / 0.045;
        x -= Math.sign(x) * hd * 0.018;
        z -= hd * 0.022;
      }
      // Narrow bony chin
      if (y < -0.115 && ax < 0.042) {
        z += (1 - ax / 0.042) * 0.022;
      }
      // Sunken temples
      const templeDist = Math.hypot(ax - 0.098, y - 0.06);
      if (templeDist < 0.048) {
        x -= Math.sign(x) * (1 - templeDist / 0.048) * 0.014;
      }
    }
    hPos.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  const skull = new THREE.Mesh(headGeo, faceMat);
  head.add(skull);

  // Subtle gaunt hooked nose bridge + shadowed nostrils
  const noseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.048, 0.132),
    new THREE.Vector3(0, 0.012, 0.168),
    new THREE.Vector3(0, -0.026, 0.184),
    new THREE.Vector3(0, -0.04, 0.155),
  ]);
  head.add(new THREE.Mesh(new THREE.TubeGeometry(noseCurve, 8, 0.0115, 7, false), faceMat));
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), skinDarkMat);
    nostril.position.set(side * 0.014, -0.032, 0.155);
    head.add(nostril);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 7), skinDarkMat);
    ear.scale.set(0.3, 1.15, 0.65);
    ear.position.set(side * 0.118, 0.008, -0.02);
    head.add(ear);
  }

  // Pitch-dark hollow eye sockets + heavy shadowed upper brow hood + haunting pale cataract eyes
  const socketMat = new THREE.MeshStandardMaterial({ color: 0x050304, roughness: 0.99 });
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), socketMat);
    socket.scale.set(1.18, 0.86, 0.56);
    socket.position.set(side * 0.043, 0.02, 0.116);
    head.add(socket);

    // Shadowed furrowed brow hood angled DOWN inward for menacing sinister glare
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.015, 0.03), skinDarkMat);
    brow.position.set(side * 0.044, 0.044, 0.132);
    brow.rotation.z = side * 0.28;
    head.add(brow);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0102, 10, 8), eyeMat);
    eye.position.set(side * 0.043, 0.019, 0.129);
    head.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 6), irisCatchMat);
    pupil.position.set(side * 0.043, 0.019, 0.138);
    head.add(pupil);
  }

  // Deep recessed gaunt snarling mouth shadow (no goofy pink cartoon lips!)
  const mouthCavity = new THREE.Mesh(
    new THREE.SphereGeometry(0.034, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x0b0304, roughness: 0.99 })
  );
  mouthCavity.scale.set(1.22, 0.34, 0.45);
  mouthCavity.position.set(0, -0.088, 0.118);
  head.add(mouthCavity);

  // Subtle pale withered lip rims + dark crooked teeth peeking inside mouth shadow
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x52413f, roughness: 0.82 });
  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0055, 6, 12, Math.PI), lipMat);
  upperLip.position.set(0, -0.088, 0.124);
  upperLip.scale.set(1.25, 0.55, 0.8);
  const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 12, Math.PI), lipMat);
  lowerLip.position.set(0, -0.09, 0.124);
  lowerLip.rotation.z = Math.PI;
  lowerLip.scale.set(1.2, 0.5, 0.8);
  head.add(upperLip, lowerLip);

  const teethMat = new THREE.MeshStandardMaterial({ color: 0x8f8264, roughness: 0.65 });
  for (let ti = -1; ti <= 1; ti++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.008, 0.005), teethMat);
    tooth.position.set(ti * 0.011, -0.084, 0.13);
    head.add(tooth);
  }

  // Full sculpted dark silver-grey hair mass covering scalp, crown, back & temples cleanly!
  const hairCrownGeo = new THREE.SphereGeometry(0.156, 20, 16);
  const hcPos = hairCrownGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hcPos.count; i++) {
    let x = hcPos.getX(i);
    let y = hcPos.getY(i);
    let z = hcPos.getZ(i);
    const ang = Math.atan2(x, z);
    const wave = Math.sin(ang * 11) * 0.006 + Math.cos(y * 28) * 0.004;
    // Tuck lower front hair out of face so only crown, temples & back stay covered
    if (z > 0.03 && y < 0.085) {
      z = 0.028;
      y = Math.max(y, -0.02);
    }
    hcPos.setXYZ(i, (x + Math.sign(x) * wave) * 0.9, y * 1.16, (z + wave) * 1.05);
  }
  hairCrownGeo.computeVertexNormals();
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairDarkMat);
  hairCrown.position.set(0, 0.032, -0.024);
  head.add(hairCrown);

  // Sculpted silver-grey hair volume ridge streaks curving smoothly back into messy bun
  const makeHairCurtain = (pts: THREE.Vector3[], width: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 10, width, 6, false);
    tube.scale(1.0, 0.62, 1.0);
    return new THREE.Mesh(tube, mat);
  };
  for (let i = -3; i <= 3; i++) {
    const xOff = i * 0.031;
    head.add(
      makeHairCurtain(
        [
          new THREE.Vector3(xOff * 0.85, 0.148 - Math.abs(i) * 0.014, 0.072 - Math.abs(i) * 0.01),
          new THREE.Vector3(xOff * 1.05, 0.19 - Math.abs(i) * 0.012, -0.015),
          new THREE.Vector3(xOff * 0.9, 0.11 - Math.abs(i) * 0.016, -0.145),
          new THREE.Vector3(xOff * 0.35, 0.015, -0.185),
        ],
        0.028 - Math.abs(i) * 0.002,
        i % 2 === 0 ? hairMat : hairDarkMat
      )
    );
  }

  // Tight messy low twisted bun at nape of neck
  const bunCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.074, 1), hairDarkMat);
  bunCore.scale.set(1.12, 0.85, 0.94);
  bunCore.position.set(0, 0.008, -0.185);
  head.add(bunCore);
  const bunWrap = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.016, 6, 12), hairMat);
  bunWrap.position.set(0, 0.008, -0.188);
  bunWrap.rotation.x = 0.4;
  head.add(bunWrap);

  // Organic curved side hair locks hugging temples & jaw down toward bun/shoulders (NO flat ruler planes!)
  for (const side of [-1, 1]) {
    head.add(
      makeHairCurtain(
        [
          new THREE.Vector3(side * 0.095, 0.125, 0.045),
          new THREE.Vector3(side * 0.128, 0.045, 0.022),
          new THREE.Vector3(side * 0.124, -0.055, 0.012),
          new THREE.Vector3(side * 0.105, -0.145, -0.025),
        ],
        0.024,
        hairDarkMat
      )
    );
    head.add(
      makeHairCurtain(
        [
          new THREE.Vector3(side * 0.088, 0.105, -0.01),
          new THREE.Vector3(side * 0.132, 0.02, -0.032),
          new THREE.Vector3(side * 0.122, -0.09, -0.05),
          new THREE.Vector3(side * 0.095, -0.19, -0.045),
        ],
        0.022,
        hairMat
      )
    );
  }

  // Tapered bony anatomical upper arm -> elbow -> gaunt forearm -> clawed hand
  const makeArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    // Tucked smoothly beneath tattered shawl on upperBody so zero floating joint spheres appear!
    g.position.set(side * 0.215, 0.44, -0.01);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), ragMat);
    g.add(shoulderCap);

    // Tapered upper arm sleeve
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.34, 10), cardiganMat);
    upperArm.position.set(side * 0.025, -0.16, 0.025);
    upperArm.rotation.z = side * 0.12;
    upperArm.rotation.x = -0.16;
    g.add(upperArm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cardiganMat);
    elbow.position.set(side * 0.045, -0.32, 0.055);
    g.add(elbow);

    // Gaunt thin tattered forearm extending forward
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.3, 8), skinDarkMat);
    forearm.position.set(side * 0.03, -0.46, 0.15);
    forearm.rotation.x = -0.68;
    forearm.rotation.z = side * -0.08;
    g.add(forearm);

    const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.08, 8), ragMat);
    sleeveCuff.position.set(side * 0.038, -0.37, 0.09);
    sleeveCuff.rotation.x = -0.62;
    g.add(sleeveCuff);

    const hand = new THREE.Group();
    hand.position.set(side * 0.015, -0.57, 0.245);
    hand.rotation.x = -0.45;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.072, 0.024), skinMat);
    hand.add(palm);

    // Curled gaunt clawed fingers
    for (let f = 0; f < 4; f++) {
      const fx = (f - 1.5) * 0.014;
      const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.004, 0.055, 5), skinMat);
      f1.position.set(fx, -0.055, 0.018);
      f1.rotation.x = 0.65;
      const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0025, 0.042, 5), skinDarkMat);
      f2.position.set(fx, -0.082, 0.048);
      f2.rotation.x = 1.25;
      hand.add(f1, f2);
    }
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0035, 0.048, 5), skinMat);
    thumb.position.set(-side * 0.036, -0.018, 0.018);
    thumb.rotation.z = side * 0.62;
    thumb.rotation.x = 0.45;
    hand.add(thumb);
    g.add(hand);
    return g;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  upperBody.add(leftArm, rightArm);

  // RIGHT HAND: Synced weathered baseball bat GLB (fallback to nailed oak bat if GLB unavailable)
  const batGroup = new THREE.Group();
  batGroup.position.set(0.015, -0.585, 0.275);
  batGroup.rotation.x = Math.PI / 2 - 0.14;
  const ironBandMat = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.88, roughness: 0.34 });
  const batGlb = cloneBatGlb();
  if (batGlb) {
    batGlb.position.y = 0.04;
    batGlb.scale.set(1.12, 1.05, 1.12);
    batGroup.add(batGlb);
  } else {
    const batPts = [
      new THREE.Vector2(0.004, -0.22),
      new THREE.Vector2(0.024, -0.2),
      new THREE.Vector2(0.018, -0.08),
      new THREE.Vector2(0.022, 0.08),
      new THREE.Vector2(0.038, 0.32),
      new THREE.Vector2(0.046, 0.56),
      new THREE.Vector2(0.042, 0.62),
      new THREE.Vector2(0.005, 0.64),
    ];
    const batMesh = new THREE.Mesh(
      new THREE.LatheGeometry(batPts, 12),
      new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.78 })
    );
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.94 });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.24, 10), gripMat);
    grip.position.y = -0.06;
    const bloodMat = new THREE.MeshStandardMaterial({ color: 0x2d0709, roughness: 0.48 });
    const bloodTip = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.039, 0.28, 12), bloodMat);
    bloodTip.position.y = 0.5;
    const batCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), bloodMat);
    batCap.scale.set(1, 0.45, 1);
    batCap.position.y = 0.635;
    batGroup.add(batCap);
    const nailMat = new THREE.MeshStandardMaterial({ color: 0x625e59, metalness: 0.86, roughness: 0.36 });
    for (const by of [0.34, 0.5, 0.59]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0065, 5, 12), ironBandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = by;
      batGroup.add(band);
    }
    const nailAngles = [0, 1.25, 2.5, 3.75, 5.0];
    nailAngles.forEach((na, ni) => {
      const nail = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.088, 5), nailMat);
      const ny = 0.39 + (ni % 3) * 0.08;
      nail.position.set(Math.cos(na) * 0.06, ny, Math.sin(na) * 0.06);
      nail.rotation.z = -Math.PI / 2;
      nail.rotation.y = -na;
      batGroup.add(nail);
    });
    batGroup.add(batMesh, grip, bloodTip);
  }
  rightArm.add(batGroup);

  // LEFT HAND: Gnarled crooked iron-tipped cane kissing floor cleanly (0.44 + 1.12 - 1.56 = 0)
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, -0.55, 0.24),
    new THREE.Vector3(-0.015, -0.49, 0.31),
    new THREE.Vector3(-0.015, -0.57, 0.34),
    new THREE.Vector3(-0.015, -1.06, 0.31),
    new THREE.Vector3(-0.015, -1.555, 0.28),
  ]);
  const caneMat = new THREE.MeshStandardMaterial({ color: 0x261b14, roughness: 0.78 });
  const caneMesh = new THREE.Mesh(new THREE.TubeGeometry(caneCurve, 16, 0.015, 7, false), caneMat);
  caneMesh.castShadow = true;
  leftArm.add(caneMesh);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.075, 8), ironBandMat);
  ferrule.position.set(-0.015, -1.525, 0.28);
  leftArm.add(ferrule);

  body.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
  });

  const update = (
    mode: EntityMode,
    timeSec: number,
    stepPhase: number,
    cutsceneOverride?: { kind: 'caught' | 'die'; progress: number }
  ) => {
    if (cutsceneOverride) {
      const pr = cutsceneOverride.progress;
      const swing =
        pr < 0.32 ? -2.45 * (pr / 0.32) : pr < 0.52 ? -2.45 + 3.1 * ((pr - 0.32) / 0.2) : 0.65 - (pr - 0.52) * 0.3;
      body.rotation.set(0, Math.sin(timeSec * 12) * 0.06, 0);
      body.position.y = 0;
      upperBody.position.y = 1.12;
      upperBody.rotation.x = pr < 0.32 ? 0.12 : 0.38;
      upperBody.rotation.z = Math.sin(timeSec * 22) * 0.04;
      head.rotation.x = -0.06;
      head.rotation.y = 0;
      head.rotation.z = Math.sin(timeSec * 14) * 0.11;
      rightArm.rotation.x = swing;
      leftArm.rotation.x = -0.95;
      eyeMat.emissive.setHex(0xb81a20);
      eyeMat.emissiveIntensity = 1.65 + Math.sin(timeSec * 28) * 0.45;
      return;
    }

    if (mode === 'stunned') {
      body.rotation.set(0, Math.sin(timeSec * 5) * 0.06, 0);
      body.position.y = 0;
      upperBody.position.y = 1.0;
      upperBody.rotation.x = 0.4;
      upperBody.rotation.z = 0;
      head.rotation.z = Math.sin(timeSec * 15) * 0.22;
      head.rotation.x = 0.28;
      leftArm.rotation.x = -0.22;
      rightArm.rotation.x = -0.22;
      eyeMat.emissive.setHex(0x6c8eb8);
      eyeMat.emissiveIntensity = 0.35 + Math.sin(timeSec * 18) * 0.2;
      return;
    }

    const chasing = mode === 'chase' || mode === 'telegraph';
    const isMoving = mode !== 'search';
    const hipAmp = isMoving ? (chasing ? 0.42 : 0.27) : 0;
    const kneeAmp = isMoving ? (chasing ? 0.56 : 0.36) : 0;

    const solveLeg = (
      leg: typeof rightLeg,
      shadow: THREE.Mesh,
      phase: number,
      limpScale: number
    ): number => {
      const s = Math.sin(phase);
      const swingLift = Math.max(0, Math.cos(phase));
      const hipRot = -s * hipAmp * limpScale;
      const kneeRot = swingLift * kneeAmp * limpScale + 0.04;
      leg.hipPivot.rotation.x = hipRot;
      leg.kneePivot.rotation.x = kneeRot;
      leg.footPivot.rotation.x = -(hipRot + kneeRot);
      const soleY = 0.78 - 0.38 * Math.cos(hipRot) - 0.36 * Math.cos(hipRot + kneeRot) - 0.04;
      const footZ = 0.38 * Math.sin(-hipRot) + 0.36 * Math.sin(-(hipRot + kneeRot)) + 0.05;
      shadow.position.set(leg.baseX, 0.014, footZ);
      const heightFade = Math.max(0.32, 1 - Math.max(0, soleY) * 4.5);
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.9 * heightFade;
      return soleY;
    };

    const rSoleY = solveLeg(rightLeg, rightFootShadow, stepPhase, 1.0);
    const lSoleY = solveLeg(leftLeg, leftFootShadow, stepPhase + Math.PI, 0.85);
    const groundDelta = Math.min(rSoleY, lSoleY);
    rightLeg.hipPivot.position.y = 0.78 - groundDelta;
    leftLeg.hipPivot.position.y = 0.78 - groundDelta;

    const stride = Math.sin(stepPhase);
    const limp = stride > 0 ? stride * 0.042 : stride * 0.022;
    const breath = Math.sin(timeSec * (chasing ? 5.6 : 2.1)) * 0.018;
    const twitch = Math.sin(timeSec * (chasing ? 16 : 6.2)) > 0.94 ? 0.1 : 0;

    // Keep skirt anchored firmly to floorboards (rotation on upperBody waist pivot, body stays flush!)
    body.rotation.x = 0;
    body.rotation.y = stride * (chasing ? 0.08 : 0.045);
    body.rotation.z = 0;
    body.position.y = Math.min(0, -groundDelta);
    upperBody.position.y = 1.12 - (isMoving ? Math.abs(Math.sin(stepPhase)) * 0.014 : 0);
    upperBody.rotation.x = (chasing ? 0.24 : 0.13) + breath + twitch * 0.14;
    upperBody.rotation.z = limp * (chasing ? 1.2 : 0.8);

    skirtAoShadow.position.set(0, 0.01, 0);
    head.rotation.z = Math.sin(timeSec * (chasing ? 9 : 1.8)) * (chasing ? 0.13 : 0.08) + twitch;
    head.rotation.x = chasing ? -0.14 : 0.06;

    const rightTarget = mode === 'telegraph' ? -1.9 : chasing ? -1.3 : -0.16;
    const leftTarget = chasing ? -0.65 : -0.05;
    leftArm.rotation.x += (leftTarget + stride * 0.12 - leftArm.rotation.x) * 0.18;
    rightArm.rotation.x += (rightTarget - stride * 0.22 - rightArm.rotation.x) * 0.2;

    if (chasing) {
      eyeMat.emissive.setHex(0xc93036);
      eyeMat.emissiveIntensity = 1.25 + Math.sin(timeSec * 14) * 0.35;
    } else if (mode === 'investigate') {
      eyeMat.emissive.setHex(0xd4a46a);
      eyeMat.emissiveIntensity = 0.82;
    } else {
      eyeMat.emissive.setHex(0x8ea0a3);
      eyeMat.emissiveIntensity = 0.5;
    }
  };

  return { root, body, head, leftArm, rightArm, eyeMat, usesGlbGhost: false, update };
}

export interface ExitDoorRig {
  group: THREE.Group;
  updateLocks: (locks: LockStatus, timeSec: number) => void;
}

export function createExitDoorLockOverlay(width: number, height: number): ExitDoorRig {
  const group = new THREE.Group();

  const planks = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6a492e, roughness: 0.9 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.82, roughness: 0.42 });
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.22, 0.08), plankMat);
  p1.position.set(0, height * 0.62, 0.06);
  p1.rotation.z = 0.06;
  const p2 = p1.clone();
  p2.position.set(0, height * 0.4, 0.065);
  p2.rotation.z = -0.05;
  planks.add(p1, p2);
  for (const px of [-width * 0.36, width * 0.36]) {
    const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6), ironMat);
    nail.rotation.x = Math.PI / 2;
    nail.position.set(px, height * 0.62, 0.11);
    planks.add(nail);
    const n2 = nail.clone();
    n2.position.y = height * 0.4;
    planks.add(n2);
  }
  group.add(planks);

  // Heavy chained padlock
  const padlock = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd0a24a, metalness: 0.82, roughness: 0.28 });
  // Hanging chain links across center
  for (let i = -3; i <= 3; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 10), ironMat);
    link.position.set(i * 0.12, height * 0.51, 0.09);
    link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
    padlock.add(link);
  }
  const padlockGlb = cloneOldLockGlb() ?? clonePadlockGlb();
  if (padlockGlb) {
    padlockGlb.position.set(0, height * 0.52, 0.13);
    padlock.add(padlockGlb);
  } else {
    const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.1), brassMat);
    lockBody.position.set(0, height * 0.5, 0.12);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 8, 12, Math.PI), ironMat);
    shackle.position.set(0, height * 0.5 + 0.13, 0.12);
    padlock.add(lockBody, shackle);
  }
  group.add(padlock);

  const deadbolt = new THREE.Group();
  const deadboltGlb = cloneRustyDoorLockGlb();
  if (deadboltGlb) {
    deadboltGlb.position.set(width * 0.22, height * 0.31, 0.09);
    deadbolt.add(deadboltGlb);
  } else {
    const dbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.1, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xbcc6d0, metalness: 0.88, roughness: 0.24 })
    );
    dbMesh.position.set(width * 0.22, height * 0.31, 0.07);
    deadbolt.add(dbMesh);
  }
  group.add(deadbolt);

  const keypadGlb = cloneKeypadLockGlb();
  if (keypadGlb) {
    keypadGlb.position.set(width * 0.58, height * 0.52, 0.1);
    group.add(keypadGlb);
  } else {
    const keypadBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.34, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.5, metalness: 0.55 })
    );
    keypadBox.position.set(width * 0.58, height * 0.52, 0.08);
    group.add(keypadBox);
  }
  const keypadLedMat = new THREE.MeshStandardMaterial({
    color: 0xd93c3c,
    emissive: 0xd93c3c,
    emissiveIntensity: 1.8,
  });
  const keypadLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), keypadLedMat);
  keypadLed.position.set(width * 0.58, height * 0.56, 0.13);
  group.add(keypadLed);

  const alarmBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.16, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x33353b, roughness: 0.6, metalness: 0.45 })
  );
  alarmBox.position.set(0, height * 0.86, 0.08);
  group.add(alarmBox);
  const alarmLedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xff2b2b,
    emissiveIntensity: 2.2,
  });
  const alarmLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), alarmLedMat);
  alarmLed.position.set(0, height * 0.86, 0.15);
  group.add(alarmLed);

  const updateLocks = (locks: LockStatus, timeSec: number) => {
    planks.visible = !locks.planksRemoved;
    padlock.visible = !locks.padlockOpened;
    deadbolt.visible = !locks.deadboltUnlocked;

    if (locks.keypadUnlocked) {
      keypadLedMat.color.setHex(0x4ade80);
      keypadLedMat.emissive.setHex(0x22c55e);
      keypadLedMat.emissiveIntensity = 1.6;
    } else {
      keypadLedMat.color.setHex(0xf59e0b);
      keypadLedMat.emissive.setHex(0xd97706);
      keypadLedMat.emissiveIntensity = 1.3 + Math.sin(timeSec * 3.5) * 0.5;
    }

    if (locks.alarmDisabled) {
      alarmLedMat.color.setHex(0x3a4240);
      alarmLedMat.emissive.setHex(0x000000);
      alarmLedMat.emissiveIntensity = 0;
    } else {
      const blink = Math.sin(timeSec * 6.5) > 0.25 ? 2.6 : 0.3;
      alarmLedMat.color.setHex(0xe53935);
      alarmLedMat.emissive.setHex(0xd32f2f);
      alarmLedMat.emissiveIntensity = blink;
    }
  };

  return { group, updateLocks };
}

export function createFixtureMesh(
  type: string,
  opened: boolean,
  textures?: TextureBundle,
  uid?: string,
  sectionsOpened?: [boolean, boolean, boolean]
): THREE.Group {
  const g = new THREE.Group();
  const pbr = getPbrTexturePack();
  const woodMap = pbr.seamlessWood?.color ?? pbr.oakVeneerCol ?? textures?.mahogany ?? null;
  const woodNormal = pbr.seamlessWood?.normal ?? pbr.planks?.normal ?? textures?.mahoganyNormal ?? null;
  const woodRoughness = pbr.seamlessWood?.roughness ?? pbr.planks?.roughness ?? textures?.mahoganyRoughness ?? null;
  const darkWood = new THREE.MeshStandardMaterial({
    color: pbr.seamlessWood ? 0x614836 : pbr.oakVeneerCol ? 0x5c4433 : woodMap ? 0x6a4e3b : 0x24160e,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: woodNormal ? new THREE.Vector2(0.85, 0.85) : undefined,
    roughnessMap: woodRoughness,
    roughness: woodRoughness ? 0.92 : 0.76,
    metalness: 0.04,
  });
  const trimWood = new THREE.MeshStandardMaterial({
    color: pbr.seamlessWood ? 0x433022 : pbr.oakVeneerCol ? 0x3b2a1e : woodMap ? 0x453124 : 0x160d08,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: woodNormal ? new THREE.Vector2(0.95, 0.95) : undefined,
    roughnessMap: woodRoughness,
    roughness: woodRoughness ? 0.96 : 0.84,
    metalness: 0.03,
  });
  const rotWood = new THREE.MeshStandardMaterial({
    color: pbr.oldBoards ? 0x736352 : pbr.oakVeneerCol ? 0x6d523d : woodMap ? 0x7b5f47 : 0x2f2015,
    map: pbr.oldBoards?.color ?? woodMap,
    normalMap: pbr.oldBoards?.normal ?? woodNormal,
    normalScale: woodNormal ? new THREE.Vector2(1.05, 1.05) : undefined,
    roughnessMap: pbr.oldBoards?.roughness ?? woodRoughness,
    roughness: woodRoughness ? 0.94 : 0.82,
    metalness: 0.02,
  });
  const cavityMat = new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.98 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: pbr.metalSteel ? 0x6d747d : 0x3a3e44,
    map: pbr.metalSteel?.color ?? null,
    normalMap: pbr.metalSteel?.normal ?? null,
    roughnessMap: pbr.metalSteel?.roughness ?? null,
    metalness: 0.78,
    roughness: pbr.metalSteel ? 0.9 : 0.52,
  });
  const rustStrapMat = new THREE.MeshStandardMaterial({
    color: pbr.metalRust ? 0x806a5c : 0x3a3e44,
    map: pbr.metalRust?.color ?? null,
    normalMap: pbr.metalRust?.normal ?? null,
    roughnessMap: pbr.metalRust?.roughness ?? null,
    metalness: 0.68,
    roughness: pbr.metalRust ? 0.95 : 0.58,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9b7738, metalness: 0.82, roughness: 0.36 });

  if (type === 'wardrobe') {
    g.add(getContactShadow(0.78));
    const wardrobeGlb = cloneWardrobeGlb();
    if (wardrobeGlb) {
      g.add(wardrobeGlb);
      return g;
    }
    // Raised rotting oak cabinet fallback when wardrobe GLB is still loading
    for (const lx of [-0.5, 0.5]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), trimWood);
        leg.position.set(lx, 0.06, lz);
        g.add(leg);
      }
    }
    const cabinetBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.02, 0.24), darkWood);
    cabinetBack.position.set(0, 1.11, -0.22);
    cabinetBack.castShadow = true;
    g.add(cabinetBack);

    const sideWallGeo = new THREE.BoxGeometry(0.08, 2.02, 0.56);
    const sideL = new THREE.Mesh(sideWallGeo, darkWood);
    sideL.position.set(-0.56, 1.11, 0.04);
    const sideR = new THREE.Mesh(sideWallGeo, darkWood);
    sideR.position.set(0.56, 1.11, 0.04);
    g.add(sideL, sideR);

    const cavity = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.84, 0.04), cavityMat);
    cavity.position.set(0, 1.11, -0.09);
    g.add(cavity);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.13, 0.8), trimWood);
    crown.position.set(0, 2.16, 0);
    crown.rotation.z = -0.012;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.11, 0.74), trimWood);
    plinth.position.y = 0.14;
    g.add(crown, plinth);

    // Left closed door with recessed trim panel & claw gouges
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.84, 0.055), rotWood);
    leftDoor.name = 'wardrobe_door_left';
    leftDoor.position.set(-0.285, 1.11, 0.32);
    const lInset = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.54, 0.03), trimWood);
    lInset.position.set(0, 0, 0.024);
    const lEscutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.02), brassMat);
    lEscutcheon.position.set(0.18, -0.02, 0.038);
    const lKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), brassMat);
    lKnob.position.set(0.18, 0.02, 0.06);
    leftDoor.add(lInset, lEscutcheon, lKnob);
    // Faint scratched claw marks
    for (let c = 0; c < 3; c++) {
      const scratch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.34, 0.015), trimWood);
      scratch.position.set(-0.08 + c * 0.04, 0.22 - c * 0.03, 0.038);
      scratch.rotation.z = -0.22;
      leftDoor.add(scratch);
    }
    g.add(leftDoor);

    // Right door slightly ajar revealing pitch-black interior slit!
    const rightPivot = new THREE.Group();
    rightPivot.name = 'wardrobe_door_right';
    rightPivot.position.set(0.56, 1.11, 0.32);
    rightPivot.rotation.y = 0.17;
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.84, 0.055), rotWood);
    rightDoor.position.set(-0.275, 0, 0);
    const rInset = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.54, 0.03), trimWood);
    rInset.position.set(0, 0, 0.024);
    const rKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), brassMat);
    rKnob.position.set(-0.18, 0.02, 0.06);
    rightDoor.add(rInset, rKnob);
    rightPivot.add(rightDoor);
    g.add(rightPivot);
  } else if (type === 'bed') {
    if (uid === 'bed_parlor_sofa' || uid === 'bed_dining_settee') {
      const sofa = uid === 'bed_dining_settee' ? cloneOldSofaGlb() ?? cloneSofaGlb() : cloneSofaGlb();
      g.add(getContactShadow(1.06));
      if (sofa) {
        sofa.scale.setScalar(uid === 'bed_dining_settee' ? 0.92 : 0.68);
        g.add(sofa);
      }
      return g;
    }
    const gothicBed = cloneGothicBedGlb();
    g.add(getContactShadow(1.24));
    if (gothicBed) {
      gothicBed.rotation.y = -Math.PI / 2;
      gothicBed.scale.set(1.05, 1.32, 1.05);
      g.add(gothicBed);
    }
    return g;
  } else if (type === 'table') {
    const tableGlb = cloneWoodenTableGlb();
    g.add(getContactShadow(0.92));
    if (tableGlb) {
      // Native WoodenTable_03 height is 0.83m -> 0.96 scale = 0.797m (~0.80m matching candles/books)
      tableGlb.scale.set(1.2, 0.96, 1.15);
      g.add(tableGlb);
    }
    return g;
  } else if (type === 'safe') {
    g.add(getContactShadow(0.55));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.92, 0.72), metalMat);
    body.position.y = 0.46;
    g.add(body);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.78, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x383d44, metalness: 0.82, roughness: 0.34 })
    );
    door.name = 'container_lid';
    door.position.set(opened ? -0.35 : 0, 0.46, opened ? 0.58 : 0.38);
    door.rotation.y = opened ? -1.4 : 0;
    g.add(door);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 14), brassMat);
    wheel.position.set(0.08, 0.46, 0.06);
    door.add(wheel);
  } else if (type === 'fuse_box') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.84, 0.28), metalMat);
    box.position.y = 1.48;
    g.add(box);
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.46, 8),
      new THREE.MeshStandardMaterial({ color: opened ? 0x3e4440 : 0xcc3333, roughness: 0.6 })
    );
    wire.position.set(0, 1.42, 0.16);
    g.add(wire);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 8),
      new THREE.MeshStandardMaterial({
        color: opened ? 0x34d399 : 0xef4444,
        emissive: opened ? 0x10b981 : 0xdc2626,
        emissiveIntensity: 2.0,
      })
    );
    led.position.set(0.16, 1.72, 0.16);
    g.add(led);
  } else if (type === 'crate') {
    g.add(getContactShadow(0.62));
    const crateMat = pbr.oldBoards
      ? new THREE.MeshStandardMaterial({
          color: 0x7c6f60,
          map: pbr.oldBoards.color,
          normalMap: pbr.oldBoards.normal,
          roughnessMap: pbr.oldBoards.roughness,
          roughness: 0.95,
        })
      : new THREE.MeshStandardMaterial({ color: 0x6b4b2f, roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.88), crateMat);
    body.position.y = 0.39;
    g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.94), darkWood);
    lid.name = 'container_lid';
    lid.position.set(0, opened ? 0.42 : 0.82, opened ? 0.64 : 0);
    lid.rotation.x = opened ? 1.15 : 0;
    g.add(lid);
  } else if (type === 'chest') {
    g.add(getContactShadow(0.68));
    const chestGlb = cloneToolChestGlb();
    if (chestGlb) {
      chestGlb.scale.setScalar(1.18);
      // Wrap GLB lid & lid hinge in a rear-pivot group so opening swings the steel lid backward
      const lidNode = chestGlb.getObjectByName('metal_tool_chest_lid');
      const lidHinge = chestGlb.getObjectByName('metal_tool_chest_hinge_lid');
      const lockNode = chestGlb.getObjectByName('metal_tool_chest_lock');
      if (lidNode) {
        const pivot = new THREE.Group();
        pivot.name = 'container_lid';
        pivot.userData.isGlbHinge = true;
        const parentObj = lidNode.parent ?? chestGlb;
        const hingePos = new THREE.Vector3(-0.027, 0.345, -0.144);
        pivot.position.copy(hingePos);
        parentObj.add(pivot);
        [lidNode, lidHinge, lockNode].forEach((part) => {
          if (!part) return;
          part.position.sub(hingePos);
          pivot.add(part);
        });
        if (opened) pivot.rotation.x = -1.62;
      }
      g.add(chestGlb);
      return g;
    }
    const chestMat = pbr.seamlessWood
      ? new THREE.MeshStandardMaterial({
          color: 0x5c402c,
          map: pbr.seamlessWood.color,
          normalMap: pbr.seamlessWood.normal,
          roughnessMap: pbr.seamlessWood.roughness,
          roughness: 0.88,
        })
      : new THREE.MeshStandardMaterial({ color: 0x4b2f1f, roughness: 0.86 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.66), chestMat);
    body.position.y = 0.28;
    g.add(body);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.7), rustStrapMat);
    strap.position.set(-0.32, 0.29, 0);
    g.add(strap);
    const strap2 = strap.clone();
    strap2.position.x = 0.32;
    g.add(strap2);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.18, 0.68), darkWood);
    lid.name = 'container_lid';
    lid.position.set(0, opened ? 0.78 : 0.65, opened ? -0.34 : 0);
    lid.rotation.x = opened ? -1.25 : 0;
    g.add(lid);
  } else if (type === 'drawer_cabinet') {
    // 3-section Victorian chest of drawers (1.32m wide × 1.14m tall × 0.62m deep) with solid sliding rails
    const secFlags: [boolean, boolean, boolean] =
      sectionsOpened ?? [opened, opened, opened];
    g.add(getContactShadow(0.86));

    // Hollow outer carcass (sides, back, plinth, top ledge, and 2 horizontal dividers)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.06, 0.06), rotWood);
    backWall.position.set(0, 0.58, -0.28);
    backWall.castShadow = true;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.06, 0.62), rotWood);
    sideL.position.set(-0.627, 0.58, 0);
    sideL.castShadow = true;
    const sideR = sideL.clone();
    sideR.position.x = 0.627;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.66), trimWood);
    plinth.position.y = 0.04;
    const topLedge = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.06, 0.68), trimWood);
    topLedge.position.set(0, 1.12, 0.01);
    const backLip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 0.045), trimWood);
    backLip.position.set(0, 1.18, -0.30);
    g.add(backWall, sideL, sideR, plinth, topLedge, backLip);

    // Interior divider shelves separating sections 1, 2, 3
    for (const sy of [0.43, 0.73]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.032, 0.56), trimWood);
      shelf.position.set(0, sy, 0);
      g.add(shelf);
    }

    // Helper for ornate antique brass bail pull handle
    const addPull = (parent: THREE.Object3D, px: number, py: number, pz: number) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.038, 0.014), brassMat);
      plate.position.set(px, py, pz);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.016, 0.02), brassMat);
      bar.position.set(px, py - 0.012, pz + 0.02);
      parent.add(plate, bar);
    };

    const sectionYs = [0.89, 0.59, 0.29] as const;
    for (let sec = 0; sec < 3; sec++) {
      const y = sectionYs[sec];
      // Dark recessed interior cavity
      const cavity = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.50), cavityMat);
      cavity.position.set(0, y, -0.02);
      g.add(cavity);

      // Sliding interactive drawer tray (back 22cm stays inside carcass when open at z=0.34)
      const tray = new THREE.Group();
      tray.name = `drawer_tray_${sec}`;
      tray.position.set(0, y, secFlags[sec] ? 0.34 : 0.0);

      const front = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.22, 0.045), darkWood);
      front.position.set(0, 0, 0.285);
      const fInset = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.018), trimWood);
      fInset.position.set(0, 0, 0.022);
      front.add(fInset);
      addPull(front, -0.30, 0, 0.034);
      addPull(front, 0.30, 0, 0.034);

      const traySideL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.16, 0.52), trimWood);
      traySideL.position.set(-0.56, -0.02, 0.01);
      const traySideR = traySideL.clone();
      traySideR.position.x = 0.56;
      const trayBack = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 0.032), trimWood);
      trayBack.position.set(0, -0.02, -0.24);
      const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.028, 0.52), trimWood);
      trayBottom.position.set(0, -0.085, 0.01);

      tray.add(front, traySideL, traySideR, trayBack, trayBottom);
      g.add(tray);
    }
  } else if (type === 'dig_spot') {
    const soilMat = new THREE.MeshStandardMaterial({
      color: pbr.courtyardDirt ? 0x84786b : 0x3b2c1e,
      map: pbr.courtyardDirt?.color ?? null,
      normalMap: pbr.courtyardDirt?.normal ?? null,
      roughnessMap: pbr.courtyardDirt?.roughness ?? null,
      roughness: 0.98,
    });
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x140e09, roughness: 1.0 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.72, 0.1, 14), soilMat);
    ring.position.y = 0.05;
    ring.scale.set(1.0, 1, 0.84);
    g.add(ring);

    const openedGroup = new THREE.Group();
    openedGroup.name = 'dig_opened';
    openedGroup.visible = opened;
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.34, 0.08, 12), pitMat);
    pit.position.y = 0.09;
    openedGroup.add(pit);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const clod = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), soilMat);
      clod.scale.set(1.2, 0.55, 0.9);
      clod.position.set(Math.cos(a) * 0.54, 0.09, Math.sin(a) * 0.45);
      openedGroup.add(clod);
    }
    g.add(openedGroup);

    const unopenedGroup = new THREE.Group();
    unopenedGroup.name = 'dig_unopened';
    unopenedGroup.visible = !opened;
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), soilMat);
    mound.scale.set(1.18, 0.38, 0.94);
    mound.position.y = 0.09;
    unopenedGroup.add(mound);
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x6f5539, roughness: 0.92 });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.04, 0.085), stakeMat);
    s1.position.y = 0.25;
    s1.rotation.y = Math.PI / 4;
    const s2 = s1.clone();
    s2.rotation.y = -Math.PI / 4;
    unopenedGroup.add(s1, s2);
    g.add(unopenedGroup);
  }

  return g;
}

export function createItemMesh(itemId: ItemId, forViewModel = false): THREE.Group {
  const g = new THREE.Group();
  const s = forViewModel ? 1.0 : 1.08;

  const isUprightProp = itemId === 'glass_bottle' || itemId === 'battery' || itemId === 'ammo' || itemId === 'lighter';

  if (!forViewModel) {
    g.add(getContactShadow(isUprightProp ? 0.2 : 0.34));
  }

  const envI = forViewModel ? 0.28 : 0.55;
  const woodMat = new THREE.MeshStandardMaterial({
    color: forViewModel ? 0x352114 : 0x4b2f1a,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: envI,
  });
  const rustIronMat = new THREE.MeshStandardMaterial({
    color: forViewModel ? 0x2d2723 : 0x443d37,
    metalness: 0.72,
    roughness: 0.54,
    envMapIntensity: envI,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: forViewModel ? 0x30363c : 0x525b64,
    metalness: 0.76,
    roughness: 0.46,
    envMapIntensity: envI,
  });
  const flakingRedMat = new THREE.MeshStandardMaterial({
    color: forViewModel ? 0x5a1917 : 0x742220,
    metalness: 0.38,
    roughness: 0.64,
    envMapIntensity: envI,
  });
  const patinaBrassMat = new THREE.MeshStandardMaterial({
    color: 0x6b7755,
    metalness: 0.74,
    roughness: 0.46,
    emissive: 0x202916,
    emissiveIntensity: forViewModel ? 0.04 : 0.24,
    envMapIntensity: envI,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb08434,
    metalness: 0.78,
    roughness: 0.34,
    emissive: 0x3b2a0c,
    emissiveIntensity: forViewModel ? 0.05 : 0.26,
    envMapIntensity: envI,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0x7f8892,
    metalness: 0.76,
    roughness: 0.34,
    emissive: 0x242c34,
    emissiveIntensity: forViewModel ? 0.04 : 0.24,
    envMapIntensity: envI,
  });

  const prop = new THREE.Group();
  prop.scale.setScalar(s);
  if (!forViewModel) {
    if (isUprightProp) {
      prop.position.y = 0.11;
    } else if (itemId === 'keypad_code') {
      prop.position.y = 0.025;
    } else {
      // Rest tools & skeleton keys naturally flat on the weathered floorboards!
      prop.rotation.x = Math.PI / 2;
      prop.position.y = 0.048;
    }
  }
  g.add(prop);

  switch (itemId) {
    case 'hammer': {
      // Classic horror carpenter's claw hammer: contoured hickory handle + forged beveled steel head & curved split claw
      const pbr = getPbrTexturePack();
      const hickoryMat = pbr.seamlessWood
        ? new THREE.MeshStandardMaterial({
            map: pbr.seamlessWood.color,
            normalMap: pbr.seamlessWood.normal,
            roughnessMap: pbr.seamlessWood.roughness,
            color: forViewModel ? 0xb5865a : 0xc69464,
            roughness: 0.78,
            metalness: 0.02,
            envMapIntensity: envI,
          })
        : new THREE.MeshStandardMaterial({
            color: forViewModel ? 0x7c502c : 0x8e5d34,
            roughness: 0.8,
            metalness: 0.02,
            envMapIntensity: envI,
          });
      const gripRubberMat = new THREE.MeshStandardMaterial({
        color: 0x1b1917,
        roughness: 0.92,
        metalness: 0.04,
        envMapIntensity: 0.14,
      });
      const forgedSteelMat = pbr.metalSteel
        ? new THREE.MeshStandardMaterial({
            map: pbr.metalSteel.color,
            normalMap: pbr.metalSteel.normal,
            roughnessMap: pbr.metalSteel.roughness,
            color: forViewModel ? 0xaab2ba : 0xbfc7cf,
            metalness: 0.84,
            roughness: 0.34,
            envMapIntensity: forViewModel ? 0.56 : 0.74,
          })
        : new THREE.MeshStandardMaterial({
            color: forViewModel ? 0x9aa2aa : 0xb2bac2,
            metalness: 0.84,
            roughness: 0.34,
            envMapIntensity: forViewModel ? 0.56 : 0.74,
          });
      const darkSteelMat = new THREE.MeshStandardMaterial({
        color: forViewModel ? 0x52565c : 0x62676e,
        metalness: 0.76,
        roughness: 0.48,
        envMapIntensity: envI,
      });
      const wedgeMat = new THREE.MeshStandardMaterial({
        color: 0xb28a44,
        metalness: 0.72,
        roughness: 0.4,
        envMapIntensity: envI,
      });

      const hammerGroup = new THREE.Group();
      // Contoured ergonomic oval hickory shaft via LatheGeometry
      const shaftPts = [
        new THREE.Vector2(0.0, -0.18),
        new THREE.Vector2(0.022, -0.175),
        new THREE.Vector2(0.025, -0.15),
        new THREE.Vector2(0.021, -0.09),
        new THREE.Vector2(0.017, -0.01),
        new THREE.Vector2(0.016, 0.08),
        new THREE.Vector2(0.021, 0.16),
        new THREE.Vector2(0.023, 0.235),
        new THREE.Vector2(0.0, 0.238),
      ];
      const shaftGeo = new THREE.LatheGeometry(shaftPts, 14);
      shaftGeo.scale(1.0, 1.0, 0.68);
      const shaftMesh = new THREE.Mesh(shaftGeo, hickoryMat);
      hammerGroup.add(shaftMesh);

      // Dark rubbed-rubber lower grip wrap with shallow ridges
      const gripPts = [
        new THREE.Vector2(0.0, -0.182),
        new THREE.Vector2(0.0245, -0.175),
        new THREE.Vector2(0.027, -0.145),
        new THREE.Vector2(0.023, -0.085),
        new THREE.Vector2(0.021, -0.04),
      ];
      const gripGeo = new THREE.LatheGeometry(gripPts, 14);
      gripGeo.scale(1.0, 1.0, 0.72);
      hammerGroup.add(new THREE.Mesh(gripGeo, gripRubberMat));

      for (let gi = 0; gi < 4; gi++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0022, 6, 14), darkSteelMat);
        ring.rotation.x = Math.PI / 2;
        ring.scale.set(1.0, 0.72, 1.0);
        ring.position.y = -0.15 + gi * 0.028;
        hammerGroup.add(ring);
      }

      // Steel collar protecting the wood neck just under the forged head
      const collarGeo = new THREE.CylinderGeometry(0.024, 0.022, 0.032, 10);
      collarGeo.scale(1.0, 1.0, 0.74);
      const collar = new THREE.Mesh(collarGeo, darkSteelMat);
      collar.position.y = 0.168;
      hammerGroup.add(collar);

      // Forged center head cheek body (beveled ExtrudeGeometry profile)
      const headShape = new THREE.Shape();
      headShape.moveTo(-0.04, 0.184);
      headShape.lineTo(0.042, 0.184);
      headShape.lineTo(0.056, 0.194);
      headShape.lineTo(0.056, 0.222);
      headShape.lineTo(0.042, 0.233);
      headShape.lineTo(-0.044, 0.233);
      headShape.lineTo(-0.056, 0.22);
      headShape.lineTo(-0.04, 0.184);
      const headBodyGeo = new THREE.ExtrudeGeometry(headShape, {
        depth: 0.034,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.003,
        bevelSegments: 2,
      });
      headBodyGeo.translate(0, 0, -0.017);
      hammerGroup.add(new THREE.Mesh(headBodyGeo, forgedSteelMat));

      // Tapered striking neck + chamfered octagonal striking face/bell (+X side)
      const strikeNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.042, 8), darkSteelMat);
      strikeNeck.rotation.z = -Math.PI / 2;
      strikeNeck.position.set(0.072, 0.209, 0);
      hammerGroup.add(strikeNeck);

      const strikeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.0185, 0.03, 8), forgedSteelMat);
      strikeBell.rotation.z = -Math.PI / 2;
      strikeBell.position.set(0.104, 0.209, 0);
      hammerGroup.add(strikeBell);

      // Curved split twin claw sweeping backward (-X, curving downward)
      const clawShape = new THREE.Shape();
      clawShape.moveTo(-0.036, 0.231);
      clawShape.quadraticCurveTo(-0.095, 0.228, -0.132, 0.158);
      clawShape.lineTo(-0.122, 0.152);
      clawShape.quadraticCurveTo(-0.088, 0.202, -0.042, 0.194);
      clawShape.closePath();

      const clawGeo = new THREE.ExtrudeGeometry(clawShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.0018,
        bevelSegments: 2,
      });
      const clawL = new THREE.Mesh(clawGeo, forgedSteelMat);
      clawL.position.z = 0.005;
      const clawR = new THREE.Mesh(clawGeo, forgedSteelMat);
      clawR.position.z = -0.017;
      hammerGroup.add(clawL, clawR);

      // Brass locking wedge seated flush inside the top eye of the hammer head
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.016), wedgeMat);
      wedge.position.set(0, 0.238, 0);
      hammerGroup.add(wedge);

      if (!forViewModel) {
        hammerGroup.scale.setScalar(1.12);
      }
      prop.add(hammerGroup);
      break;
    }
    case 'crowbar': {
      const crowbarGlb = cloneCrowbarGlb();
      if (crowbarGlb) {
        crowbarGlb.scale.setScalar(forViewModel ? 0.82 : 1.0);
        prop.add(crowbarGlb);
        break;
      }
      // Flaking red iron crowbar fallback
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), flakingRedMat);
      bar.rotation.z = 0.22;
      prop.add(bar);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.036), rustIronMat);
      hook.position.set(-0.05, 0.26, 0);
      hook.rotation.z = -0.38;
      const chisel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.04), rustIronMat);
      chisel.position.set(0.06, -0.27, 0);
      chisel.rotation.z = 0.45;
      prop.add(hook, chisel);
      break;
    }
    case 'wire_cutters': {
      const cuttersGlb = cloneCuttersGlb();
      if (cuttersGlb) {
        cuttersGlb.scale.setScalar(forViewModel ? 0.44 : 0.58);
        prop.add(cuttersGlb);
        break;
      }
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8), flakingRedMat);
      h1.position.x = -0.04;
      h1.rotation.z = -0.22;
      const h2 = h1.clone();
      h2.position.x = 0.04;
      h2.rotation.z = 0.22;
      const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 8), steelMat);
      jaw.position.y = 0.18;
      prop.add(h1, h2, jaw);
      break;
    }
    case 'safe_key':
    case 'padlock_key':
    case 'master_key': {
      const keyGlb =
        itemId === 'padlock_key'
          ? cloneTowerKeyGlb()
          : itemId === 'master_key'
          ? cloneKeychainGlb()
          : cloneOldKeyGlb();
      if (keyGlb) {
        keyGlb.scale.setScalar(forViewModel ? 0.9 : 1.08);
        prop.add(keyGlb);
        break;
      }
      // Detailed ornate skeleton keys fallback
      const mat =
        itemId === 'padlock_key'
          ? patinaBrassMat
          : itemId === 'master_key'
          ? silverMat
          : rustIronMat;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 16), mat);
      ring.position.y = 0.13;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.015, 0.28, 8), mat);
      shaft.position.y = -0.05;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.036, 0.02), mat);
      tooth.position.set(0.038, -0.14, 0);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.024, 0.02), mat);
      tooth2.position.set(0.028, -0.1, 0);
      prop.add(ring, shaft, tooth, tooth2);
      // Hanging paper tag on Master Key ("FRONT DOOR" prop reference!)
      if (itemId === 'master_key') {
        const tag = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.14, 0.012),
          new THREE.MeshStandardMaterial({ color: 0xd8cab0, roughness: 0.9 })
        );
        tag.position.set(-0.085, 0.05, 0);
        tag.rotation.z = 0.35;
        prop.add(tag);
      }
      break;
    }
    case 'keypad_code': {
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.02, 0.32),
        new THREE.MeshStandardMaterial({
          color: 0xe6dac1,
          roughness: 0.9,
          emissive: 0x3b3324,
          emissiveIntensity: 0.3,
        })
      );
      prop.add(paper);
      break;
    }
    case 'glass_bottle': {
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x5c8b78,
        roughness: 0.16,
        metalness: 0.15,
        transparent: true,
        opacity: 0.85,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.078, 0.22, 10), glassMat);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.06, 0.12, 10), glassMat);
      neck.position.y = 0.16;
      prop.add(body, neck);
      break;
    }
    case 'ward_flare': {
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.28, 10),
        new THREE.MeshStandardMaterial({ color: 0xc24938, roughness: 0.65 })
      );
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.038, 0.06, 10),
        new THREE.MeshStandardMaterial({
          color: 0xf4dc9d,
          emissive: 0xd9a043,
          emissiveIntensity: 1.5,
        })
      );
      tip.position.y = 0.15;
      prop.add(tube, tip);
      break;
    }
    case 'battery': {
      const cell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x364a5e, roughness: 0.45, metalness: 0.4 })
      );
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 12), brassMat);
      cap.position.y = 0.095;
      prop.add(cell, cap);
      break;
    }
    case 'shovel': {
      const spadeGlb = cloneSpadeGlb();
      if (spadeGlb) {
        spadeGlb.scale.setScalar(forViewModel ? 0.52 : 0.76);
        prop.add(spadeGlb);
        break;
      }
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.64, 8), woodMat);
      shaft.position.y = 0.08;
      const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8), woodMat);
      gripBar.rotation.z = Math.PI / 2;
      gripBar.position.y = 0.4;
      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.07, 8), rustIronMat);
      ferrule.position.y = -0.22;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.018), rustIronMat);
      blade.position.y = -0.34;
      const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.08, 4), steelMat);
      bladeTip.rotation.x = Math.PI;
      bladeTip.rotation.y = Math.PI / 4;
      bladeTip.scale.set(1.0, 1, 0.16);
      bladeTip.position.y = -0.47;
      prop.add(shaft, gripBar, ferrule, blade, bladeTip);
      break;
    }
    case 'gun': {
      const pistolGlb = clonePistolGlb();
      if (pistolGlb) {
        pistolGlb.scale.setScalar(forViewModel ? 1.15 : 1.25);
        pistolGlb.rotation.y = Math.PI;
        if (!forViewModel) pistolGlb.rotation.z = Math.PI / 2;
        prop.add(pistolGlb);
        break;
      }
      // Composite PBR Antique Revolver fallback
      const pbr = getPbrTexturePack();
      const gunMetalMat = new THREE.MeshStandardMaterial({
        color: forViewModel ? 0x3b4048 : 0x50565f,
        map: pbr.metalSteel?.color ?? null,
        normalMap: pbr.metalSteel?.normal ?? null,
        roughnessMap: pbr.metalSteel?.roughness ?? null,
        metalness: 0.84,
        roughness: pbr.metalSteel ? 0.72 : 0.38,
        envMapIntensity: forViewModel ? 0.45 : 0.65,
      });
      const gripWoodMat = new THREE.MeshStandardMaterial({
        color: 0x4b2c1a,
        map: pbr.seamlessWood?.color ?? null,
        normalMap: pbr.seamlessWood?.normal ?? null,
        roughnessMap: pbr.seamlessWood?.roughness ?? null,
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: envI,
      });

      const rev = new THREE.Group();
      // Barrel points along -Z in local space for natural first-person aiming
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.072, 0.13), gunMetalMat);
      frame.position.set(0, 0.012, 0.01);
      const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.14), gunMetalMat);
      topStrap.position.set(0, 0.056, 0.01);
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.068, 12), gunMetalMat);
      cylinder.rotation.x = Math.PI / 2;
      cylinder.position.set(0, 0.018, 0.012);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.24, 8), gunMetalMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.038, -0.155);
      const ejector = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 6), gunMetalMat);
      ejector.rotation.x = Math.PI / 2;
      ejector.position.set(0, 0.015, -0.12);
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.018), brassMat);
      frontSight.position.set(0, 0.058, -0.26);
      const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.038, 0.028), gunMetalMat);
      hammerSpur.position.set(0, 0.056, 0.078);
      hammerSpur.rotation.x = -0.58;
      const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 6, 12, Math.PI), gunMetalMat);
      triggerGuard.rotation.x = Math.PI;
      triggerGuard.position.set(0, -0.024, 0.005);
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.01), gunMetalMat);
      trigger.position.set(0, -0.022, 0.01);
      trigger.rotation.x = 0.25;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.145, 0.064), gripWoodMat);
      grip.position.set(0, -0.068, 0.095);
      grip.rotation.x = -0.34;
      const buttCap = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.016, 0.066), brassMat);
      buttCap.position.set(0, -0.132, 0.118);
      buttCap.rotation.x = -0.34;

      rev.add(frame, topStrap, cylinder, barrel, ejector, frontSight, hammerSpur, triggerGuard, trigger, grip, buttCap);
      if (!forViewModel) {
        rev.rotation.set(0, 0, Math.PI / 2);
      }
      prop.add(rev);
      break;
    }
    case 'ammo': {
      // Vintage .38 revolver cartridge box with exposed brass cartridges
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0x5c241d,
        roughness: 0.88,
        metalness: 0.02,
        envMapIntensity: envI,
      });
      const labelMat = new THREE.MeshStandardMaterial({
        color: 0xd8c7a3,
        roughness: 0.9,
        metalness: 0.0,
      });
      const copperMat = new THREE.MeshStandardMaterial({
        color: 0x9c613b,
        metalness: 0.78,
        roughness: 0.36,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.11), boxMat);
      const label = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.008), labelMat);
      label.position.set(0, 0.004, 0.056);
      prop.add(box, label);
      for (const bx of [-0.048, 0.0, 0.048]) {
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.068, 8), brassMat);
        casing.position.set(bx, 0.072, 0.01);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 8, 6), copperMat);
        tip.scale.set(1, 1.35, 1);
        tip.position.set(bx, 0.108, 0.01);
        prop.add(casing, tip);
      }
      break;
    }
    case 'lighter': {
      const lighterGlb = cloneLighterGlb();
      if (lighterGlb) {
        lighterGlb.scale.setScalar(forViewModel ? 1.0 : 1.25);
        prop.add(lighterGlb);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.025), brassMat);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.025), brassMat);
        cap.position.set(0.025, 0.07, 0);
        cap.rotation.z = -0.7;
        prop.add(body, cap);
      }
      if (forViewModel) {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.016, 0.048, 8),
          new THREE.MeshBasicMaterial({ color: 0xffb347 })
        );
        flame.position.set(0, 0.11, 0);
        prop.add(flame);
      }
      break;
    }
  }

  return g;
}


let sharedPortraitCache: {
  frameGeo: THREE.BoxGeometry;
  artGeo: THREE.PlaneGeometry;
  frameMat: THREE.MeshStandardMaterial;
  artMats: THREE.MeshStandardMaterial[];
} | null = null;

function paintCrackVignette(ctx: CanvasRenderingContext2D) {
  const vig = ctx.createRadialGradient(96, 128, 38, 96, 128, 152);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.78)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 192, 256);
  ctx.strokeStyle = 'rgba(12,8,6,0.38)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(12 + i * 19, (i * 43) % 210);
    ctx.lineTo(28 + i * 17, 34 + ((i * 61) % 192));
    ctx.stroke();
  }
}

function makePortraitTexture(variant: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (variant === 0) {
      // Stormy moonlit mansion silhouette with dead gnarled tree
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#18202c');
      bg.addColorStop(0.55, '#10141c');
      bg.addColorStop(1, '#07080a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 192, 256);
      const moon = ctx.createRadialGradient(118, 82, 8, 118, 82, 92);
      moon.addColorStop(0, 'rgba(165,180,205,0.45)');
      moon.addColorStop(0.45, 'rgba(65,78,96,0.2)');
      moon.addColorStop(1, 'rgba(12,14,18,0)');
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, 192, 256);
      ctx.fillStyle = 'rgba(205,215,228,0.62)';
      ctx.beginPath();
      ctx.arc(124, 76, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090a0d';
      ctx.beginPath();
      ctx.moveTo(0, 182);
      ctx.lineTo(38, 162);
      ctx.lineTo(52, 134);
      ctx.lineTo(74, 150);
      ctx.lineTo(86, 110);
      ctx.lineTo(100, 110);
      ctx.lineTo(108, 146);
      ctx.lineTo(132, 138);
      ctx.lineTo(148, 162);
      ctx.lineTo(192, 172);
      ctx.lineTo(192, 256);
      ctx.lineTo(0, 256);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#070709';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(22, 256);
      ctx.quadraticCurveTo(32, 175, 48, 112);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(38, 165);
      ctx.quadraticCurveTo(68, 132, 92, 118);
      ctx.moveTo(42, 145);
      ctx.quadraticCurveTo(22, 108, 10, 74);
      ctx.moveTo(48, 118);
      ctx.quadraticCurveTo(64, 88, 76, 62);
      ctx.stroke();
      ctx.fillStyle = 'rgba(218,148,68,0.68)';
      ctx.fillRect(91, 148, 4, 8);
    } else if (variant === 1) {
      // Haunting pale Victorian widow portrait emerging from shadow
      const bg = ctx.createRadialGradient(96, 104, 14, 96, 128, 150);
      bg.addColorStop(0, '#2a2220');
      bg.addColorStop(0.55, '#130f0e');
      bg.addColorStop(1, '#060505');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 192, 256);
      // Dark hair mass & shoulders
      ctx.fillStyle = '#0b0909';
      ctx.beginPath();
      ctx.ellipse(96, 232, 66, 72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(96, 102, 42, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      // High lace collar
      ctx.fillStyle = '#736c66';
      ctx.beginPath();
      ctx.moveTo(64, 182);
      ctx.lineTo(96, 162);
      ctx.lineTo(128, 182);
      ctx.lineTo(116, 194);
      ctx.lineTo(96, 178);
      ctx.lineTo(76, 194);
      ctx.closePath();
      ctx.fill();
      // Pale hollow face
      const faceG = ctx.createRadialGradient(94, 102, 4, 96, 108, 36);
      faceG.addColorStop(0, '#aba097');
      faceG.addColorStop(0.7, '#6b6058');
      faceG.addColorStop(1, '#1d1715');
      ctx.fillStyle = faceG;
      ctx.beginPath();
      ctx.ellipse(96, 108, 28, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      // Recessed hollow sockets with faint pale glints
      ctx.fillStyle = '#090707';
      ctx.beginPath();
      ctx.ellipse(84, 103, 7, 5, 0.1, 0, Math.PI * 2);
      ctx.ellipse(108, 103, 7, 5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(210,220,225,0.68)';
      ctx.beginPath();
      ctx.arc(84, 103, 1.8, 0, Math.PI * 2);
      ctx.arc(108, 103, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // Gaunt nose & thin dark lips
      ctx.fillStyle = 'rgba(25,18,16,0.65)';
      ctx.beginPath();
      ctx.moveTo(96, 106);
      ctx.lineTo(92, 122);
      ctx.lineTo(100, 122);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2d1c1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(86, 132);
      ctx.quadraticCurveTo(96, 129, 106, 132);
      ctx.stroke();
    } else {
      // Dark receding gothic corridor lit by a lone flickering candle
      ctx.fillStyle = '#09080b';
      ctx.fillRect(0, 0, 192, 256);
      // Perspective walls, ceiling, floor
      ctx.fillStyle = '#181416';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(74, 96); ctx.lineTo(74, 168); ctx.lineTo(0, 256);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#161315';
      ctx.beginPath();
      ctx.moveTo(192, 0); ctx.lineTo(118, 96); ctx.lineTo(118, 168); ctx.lineTo(192, 256);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1f1814';
      ctx.beginPath();
      ctx.moveTo(0, 256); ctx.lineTo(74, 168); ctx.lineTo(118, 168); ctx.lineTo(192, 256);
      ctx.closePath(); ctx.fill();
      // Distant arched doorway glowing slightly cold
      const archG = ctx.createLinearGradient(0, 96, 0, 168);
      archG.addColorStop(0, '#040406');
      archG.addColorStop(1, '#121822');
      ctx.fillStyle = archG;
      ctx.fillRect(82, 104, 28, 64);
      // Lone tall shadow figure inside arch
      ctx.fillStyle = '#030304';
      ctx.beginPath();
      ctx.ellipse(96, 126, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(90, 133, 12, 35);
      // Foreground flickering warm taper candle glow
      const glow = ctx.createRadialGradient(54, 174, 3, 54, 174, 62);
      glow.addColorStop(0, 'rgba(255,196,110,0.62)');
      glow.addColorStop(0.4, 'rgba(180,98,38,0.2)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 110, 130, 130);
      ctx.fillStyle = '#c8b898';
      ctx.fillRect(52, 178, 5, 22);
      ctx.fillStyle = '#ffe5aa';
      ctx.beginPath();
      ctx.ellipse(54.5, 173, 2.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    paintCrackVignette(ctx);
    // Warm aged oil-painting varnish glaze so portraits sit realistically into dim Victorian walls
    const varnish = ctx.createLinearGradient(0, 0, 192, 256);
    varnish.addColorStop(0, 'rgba(38,24,12,0.52)');
    varnish.addColorStop(0.5, 'rgba(54,36,18,0.44)');
    varnish.addColorStop(1, 'rgba(16,10,6,0.62)');
    ctx.fillStyle = varnish;
    ctx.fillRect(0, 0, 192, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getSharedPortraitAssets(variant = 0) {
  if (!sharedPortraitCache) {
    const frameGeo = new THREE.BoxGeometry(0.86, 1.1, 0.05);
    const artGeo = new THREE.PlaneGeometry(0.72, 0.94);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2a19, metalness: 0.72, roughness: 0.36 });
    const artMats = [0, 1, 2].map(
      (v) =>
        new THREE.MeshStandardMaterial({
          map: makePortraitTexture(v),
          roughness: 0.44,
          metalness: 0.04,
        })
    );
    frameGeo.userData.shared = true;
    artGeo.userData.shared = true;
    frameMat.userData.shared = true;
    artMats.forEach((m) => {
      m.userData.shared = true;
    });
    sharedPortraitCache = { frameGeo, artGeo, frameMat, artMats };
  }
  const artMat = sharedPortraitCache.artMats[((variant % 3) + 3) % 3];
  return {
    frameGeo: sharedPortraitCache.frameGeo,
    artGeo: sharedPortraitCache.artGeo,
    frameMat: sharedPortraitCache.frameMat,
    artMat,
  };
}

let sharedDecorMats: {
  darkWood: THREE.MeshStandardMaterial;
  agedWood: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  velvetMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  porcelainMat: THREE.MeshStandardMaterial;
  cardboardMat: THREE.MeshStandardMaterial;
  fabricDarkMat: THREE.MeshStandardMaterial;
  glassGreenMat: THREE.MeshStandardMaterial;
  deadPlantMat: THREE.MeshStandardMaterial;
  steelDarkMat: THREE.MeshStandardMaterial;
  ceramicMat: THREE.MeshStandardMaterial;
  waxMat: THREE.MeshStandardMaterial;
  paperMat: THREE.MeshStandardMaterial;
  enamelMat: THREE.MeshStandardMaterial;
  mirrorGlassMat: THREE.MeshStandardMaterial;
} | null = null;

function getSharedDecorMats() {
  if (!sharedDecorMats) {
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x2d1e15, roughness: 0.52, metalness: 0.05 });
    const agedWood = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.72, metalness: 0.02 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc8a156, roughness: 0.24, metalness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.4, metalness: 0.84 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: 0x3b151a, roughness: 0.94, metalness: 0.01 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x241612, roughness: 0.78, metalness: 0.04 });
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xaeb0a8, roughness: 0.26, metalness: 0.08 });
    const cardboardMat = new THREE.MeshStandardMaterial({ color: 0x6f573d, roughness: 0.92, metalness: 0.0 });
    const fabricDarkMat = new THREE.MeshStandardMaterial({ color: 0x201c22, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide });
    const glassGreenMat = new THREE.MeshStandardMaterial({ color: 0x22382b, roughness: 0.16, metalness: 0.2 });
    const deadPlantMat = new THREE.MeshStandardMaterial({ color: 0x3b3526, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
    const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x464d56, roughness: 0.44, metalness: 0.78 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x4f4942, roughness: 0.62, metalness: 0.05 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xd8cbb2, roughness: 0.86 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xa89b82, roughness: 0.94 });
    const enamelMat = new THREE.MeshStandardMaterial({ color: 0x8f9995, roughness: 0.3, metalness: 0.16 });
    const mirrorGlassMat = new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.18, metalness: 0.92 });
    const all = {
      darkWood,
      agedWood,
      brassMat,
      ironMat,
      velvetMat,
      leatherMat,
      porcelainMat,
      cardboardMat,
      fabricDarkMat,
      glassGreenMat,
      deadPlantMat,
      steelDarkMat,
      ceramicMat,
      waxMat,
      paperMat,
      enamelMat,
      mirrorGlassMat,
    };
    Object.values(all).forEach((m) => {
      m.userData.shared = true;
    });
    sharedDecorMats = all;
  }
  return sharedDecorMats;
}

export function createDecorProp(kind: DecorPropKind, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const {
    darkWood,
    agedWood,
    brassMat,
    ironMat,
    velvetMat,
    leatherMat,
    porcelainMat,
    cardboardMat,
    fabricDarkMat,
    glassGreenMat,
    deadPlantMat,
    steelDarkMat,
    ceramicMat,
    waxMat,
    paperMat,
    enamelMat,
    mirrorGlassMat,
  } = getSharedDecorMats();

  if (kind === 'grandfather_clock') {
    // Real-life 2.28m tall grandfather clock with clock hands & pediment crown
    g.add(getContactShadow(0.45));
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.44), darkWood);
    base.position.y = 0.22;
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.18, 0.36), darkWood);
    waist.position.y = 1.03;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 0.42), darkWood);
    hood.position.y = 1.88;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.48), agedWood);
    crown.position.y = 2.21;
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.04, 16),
      new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.7 })
    );
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 1.88, 0.22);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 16), brassMat);
    rim.position.set(0, 1.88, 0.23);
    const handMat = new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.5 });
    const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.012), handMat);
    hHand.position.set(0, 1.91, 0.245);
    const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.012), handMat);
    mHand.position.set(0.045, 1.88, 0.248);
    const pendulum = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 12), brassMat);
    pendulum.name = 'clock_pendulum';
    pendulum.rotation.x = Math.PI / 2;
    pendulum.position.set(0, 0.96, 0.2);
    g.add(base, waist, hood, crown, face, rim, hHand, mHand, pendulum);
  } else if (kind === 'tub') {
    // Full-scale cast-iron clawfoot bathtub (1.98m x 1.04m x 0.78m rim)
    g.add(getContactShadow(1.22));
    const enamel = new THREE.MeshStandardMaterial({ color: 0xaba79c, roughness: 0.34, metalness: 0.1 });
    for (const fx of [-0.76, 0.76]) {
      for (const fz of [-0.36, 0.36]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.18, 7), ironMat);
        foot.position.set(fx, 0.09, fz);
        g.add(foot);
      }
    }
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.44, 1.88, 14), enamel);
    body.rotation.z = Math.PI / 2;
    body.scale.set(0.68, 1.0, 1.0);
    body.position.y = 0.48;
    body.castShadow = true;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.075, 1.04), enamel);
    rim.position.y = 0.76;
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(1.74, 0.08, 0.84),
      new THREE.MeshStandardMaterial({ color: 0x222a2a, roughness: 0.24 })
    );
    inner.position.y = 0.74;
    const standpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.92, 8), brassMat);
    standpipe.position.set(0.92, 0.48, 0);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 6), brassMat);
    spout.rotation.z = Math.PI / 2;
    spout.position.set(0.82, 0.94, 0);
    g.add(body, rim, inner, standpipe, spout);
  } else if (kind === 'portrait') {
    const cached = getSharedPortraitAssets(variant);
    const frameOuter = new THREE.Mesh(cached.frameGeo, cached.frameMat);
    const frameInner = new THREE.Mesh(cached.artGeo, cached.artMat);
    frameInner.position.z = 0.028;
    g.add(frameOuter, frameInner);
    g.rotation.z = variant % 2 === 0 ? 0.032 : -0.028; // subtle eerie tilt
  } else if (kind === 'chandelier') {
    const chandGlb = cloneChandelierGlb();
    if (chandGlb) {
      g.add(chandGlb);
    }
    return g;
  } else if (kind === 'fireplace') {
    // Brick Parlor Fireplace with faint dying embers
    g.add(getContactShadow(1.0));
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x47342b, roughness: 0.94 });
    const surround = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.48, 0.56), brickMat);
    surround.position.y = 0.74;
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.12, 0.92), brickMat);
    hearth.position.set(0, 0.06, 0.18);
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.66), darkWood);
    mantle.position.y = 1.5;
    const firebox = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.92, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x120d0c, roughness: 0.98 })
    );
    firebox.position.set(0, 0.52, 0.14);
    const ember = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x99341b, emissive: 0xd94814, emissiveIntensity: 1.5 })
    );
    ember.position.set(0, 0.16, 0.22);
    g.add(surround, hearth, mantle, firebox, ember);
  } else if (kind === 'stove') {
    // Full-scale cast-iron Victorian kitchen range + flue pipe
    g.add(getContactShadow(0.82));
    const pbrS = getPbrTexturePack();
    const stoveIronMat = pbrS.metalSteel
      ? new THREE.MeshStandardMaterial({
          color: 0x565d66,
          map: pbrS.metalSteel.color,
          normalMap: pbrS.metalSteel.normal,
          roughnessMap: pbrS.metalSteel.roughness,
          metalness: 0.76,
          roughness: 0.85,
        })
      : ironMat;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.98, 0.84), stoveIronMat);
    body.position.y = 0.49;
    body.castShadow = true;
    const splash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.12), stoveIronMat);
    splash.position.set(0, 1.18, -0.36);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 10), stoveIronMat);
    chimney.position.set(0, 2.05, -0.32);
    g.add(body, splash, chimney);
    for (const bx of [-0.34, 0.34]) {
      for (const bz of [-0.18, 0.18]) {
        const burner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10),
          new THREE.MeshStandardMaterial({ color: 0x16181a, metalness: 0.75, roughness: 0.5 })
        );
        burner.position.set(bx, 1.0, bz);
        g.add(burner);
      }
      const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.04), darkWood);
      ovenDoor.position.set(bx, 0.42, 0.43);
      g.add(ovenDoor);
    }
  } else if (kind === 'water_tank') {
    // Huge rusted cylindrical attic water tank matching Attic survey!
    g.add(getContactShadow(1.05));
    const pbrR = getPbrTexturePack();
    const rustTankMat = new THREE.MeshStandardMaterial({
      color: pbrR.metalRust ? 0x857566 : 0x4b3f36,
      map: pbrR.metalRust?.color ?? null,
      normalMap: pbrR.metalRust?.normal ?? null,
      roughnessMap: pbrR.metalRust?.roughness ?? null,
      metalness: 0.65,
      roughness: pbrR.metalRust ? 0.92 : 0.68,
    });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 1.92, 16), rustTankMat);
    tank.position.y = 1.18;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.26, 12), ironMat);
    legs.position.y = 0.13;
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.03, 6, 16), ironMat);
    band1.rotation.x = Math.PI / 2;
    band1.position.y = 0.75;
    const band2 = band1.clone();
    band2.position.y = 1.6;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8), ironMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-0.92, 0.48, 0.2);
    const valve = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.02, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x8f2924, roughness: 0.55, metalness: 0.35 })
    );
    valve.position.set(-0.98, 0.62, 0.26);
    g.add(tank, legs, band1, band2, pipe, valve);
  } else if (kind === 'shrine') {
    // Hidden Attic Shrine stone pedestal + flickering candles!
    g.add(getContactShadow(0.75));
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c5b56, roughness: 0.92 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.72, 0.64), stoneMat);
    plinth.position.y = 0.36;
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.06, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x521d20, roughness: 0.94 })
    );
    cloth.position.y = 0.73;
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xffa63a,
      emissiveIntensity: 2.6,
    });
    for (const cx of [-0.36, 0.36]) {
      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.044, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: 0xd9cbb2, roughness: 0.88 })
      );
      candle.position.set(cx, 0.86, 0.08);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 6), flameMat);
      flame.position.set(cx, 1.01, 0.08);
      g.add(candle, flame);
    }
    g.add(plinth, cloth);
  } else if (kind === 'rug') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.014, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x451f21, roughness: 0.96, metalness: 0.0 })
    );
    base.position.y = 0.008;
    base.receiveShadow = true;
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 0.016, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x2f1817, roughness: 0.96 })
    );
    border.position.y = 0.009;
    border.receiveShadow = true;
    const inlay = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 0.017, 1.38),
      new THREE.MeshStandardMaterial({ color: 0x5d442b, roughness: 0.95 })
    );
    inlay.position.y = 0.0095;
    inlay.receiveShadow = true;
    const center = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.018, 1.18),
      new THREE.MeshStandardMaterial({ color: 0x4b2223, roughness: 0.97 })
    );
    center.position.y = 0.01;
    center.receiveShadow = true;
    g.add(base, border, inlay, center);
  } else if (kind === 'runner_rug') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.014, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x461c1d, roughness: 0.96 })
    );
    base.position.y = 0.008;
    base.receiveShadow = true;
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.016, 4.08),
      new THREE.MeshStandardMaterial({ color: 0x5c4228, roughness: 0.95 })
    );
    trim.position.y = 0.009;
    trim.receiveShadow = true;
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.017, 3.92),
      new THREE.MeshStandardMaterial({ color: 0x3f1819, roughness: 0.97 })
    );
    inner.position.y = 0.01;
    inner.receiveShadow = true;
    g.add(base, trim, inner);
  } else if (kind === 'bookshelf_glb') {
    const shelfGlb = cloneBookshelfGlb();
    g.add(getContactShadow(0.75));
    if (shelfGlb) {
      g.add(shelfGlb);
    }
    return g;
  } else if (kind === 'kitchen_counter') {
    // Grime-stained kitchen counter with recessed drawers, cracked-ajar cupboard door, & dirty sink
    g.add(getContactShadow(1.08));
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.88, 0.68), darkWood);
    base.position.y = 0.44;
    base.castShadow = true;
    base.receiveShadow = true;
    const butcher = new THREE.Mesh(
      new THREE.BoxGeometry(2.18, 0.08, 0.74),
      new THREE.MeshStandardMaterial({ color: 0x564431, roughness: 0.88 })
    );
    butcher.position.y = 0.9;
    for (let dx = -0.66; dx <= 0.66; dx += 0.66) {
      const dr = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.05), agedWood);
      dr.position.set(dx, 0.74, dx === 0 ? 0.4 : 0.35);
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), brassMat);
      k.position.set(0, 0, 0.035);
      dr.add(k);
      g.add(dr);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.04), agedWood);
      door.position.set(dx, 0.34, 0.35);
      if (dx > 0.3) {
        door.position.z = 0.41;
        door.rotation.y = 0.28;
      }
      g.add(door);
    }
    const sink = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.06, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x8d8b80, roughness: 0.42, metalness: 0.12 })
    );
    sink.position.set(-0.46, 0.94, 0.02);
    const grime = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.015, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x29241e, roughness: 0.7 })
    );
    grime.position.set(-0.46, 0.97, 0.02);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.26, 6), brassMat);
    faucet.position.set(-0.46, 1.07, -0.18);
    g.add(base, butcher, sink, grime, faucet);
  } else if (kind === 'sink_mirror') {
    // Full-scale porcelain vanity pedestal & cracked mirror (0.84m wide x 0.88m tall)
    g.add(getContactShadow(0.48));
    const porcelain = new THREE.MeshStandardMaterial({ color: 0x908c81, roughness: 0.36, metalness: 0.08 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.82, 10), porcelain);
    ped.position.y = 0.41;
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.19, 0.54), porcelain);
    bowl.position.set(0, 0.88, 0.08);
    bowl.castShadow = true;
    const stainPool = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.02, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x352519, roughness: 0.55 })
    );
    stainPool.position.set(0, 0.975, 0.08);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.24, 6), brassMat);
    faucet.position.set(0, 1.07, -0.1);
    const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.02, 0.055), darkWood);
    mFrame.position.set(0, 1.66, -0.16);
    mFrame.rotation.z = 0.03;
    const mGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.86),
      new THREE.MeshStandardMaterial({ color: 0x4c5357, metalness: 0.82, roughness: 0.34 })
    );
    mGlass.position.set(0, 1.66, -0.125);
    mGlass.rotation.z = 0.03;
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.014, 0.008), new THREE.MeshBasicMaterial({ color: 0x101112 }));
    crack.position.set(-0.05, 1.72, -0.118);
    crack.rotation.z = -0.62;
    g.add(ped, bowl, stainPool, faucet, mFrame, mGlass, crack);
  } else if (kind === 'toilet') {
    // Full-scale vintage porcelain toilet (0.48m × 0.76m × 0.86m)
    g.add(getContactShadow(0.42));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.38, 12), porcelainMat);
    base.position.set(0, 0.19, 0.08);
    base.scale.set(0.88, 1.0, 1.22);
    base.castShadow = true;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.16, 12), porcelainMat);
    bowl.position.set(0, 0.41, 0.12);
    bowl.scale.set(0.92, 1.0, 1.18);
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 12), agedWood);
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(0.9, 1.14, 1);
    seat.position.set(0, 0.5, 0.12);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.22), porcelainMat);
    tank.position.set(0, 0.64, -0.2);
    tank.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.25), porcelainMat);
    lid.position.set(0, 0.865, -0.2);
    const flush = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.045), brassMat);
    flush.position.set(-0.22, 0.76, -0.07);
    const dirtyWater = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), new THREE.MeshStandardMaterial({ color: 0x262922, roughness: 0.2 }));
    dirtyWater.rotation.x = -Math.PI / 2;
    dirtyWater.position.set(0, 0.485, 0.12);
    g.add(base, bowl, seat, tank, lid, flush, dirtyWater);
  } else if (kind === 'curtain_drapes') {
    // Floor-to-ceiling torn dark velvet drapes flanking a moonlit recessed gothic window!
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.25, 8), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 2.74, 0.14);
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.86, 0.06), darkWood);
    winFrame.position.set(0, 1.72, 0.03);
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 1.68),
      new THREE.MeshStandardMaterial({
        color: 0x162436,
        emissive: 0x2a4569,
        emissiveIntensity: 0.72,
        roughness: 0.14,
        metalness: 0.3,
      })
    );
    glassPane.position.set(0, 1.72, 0.062);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.72, 0.04), darkWood);
    barV.position.set(0, 1.72, 0.075);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.045, 0.04), darkWood);
    barH.position.set(0, 1.78, 0.075);
    g.add(rod, winFrame, glassPane, barV, barH);
    for (const side of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const pleat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.115, 2.66 - f * 0.06, 8),
          fabricDarkMat
        );
        pleat.position.set(side * (0.64 + f * 0.14), 1.38, 0.14 + (f % 2) * 0.03);
        pleat.rotation.z = side * -0.025;
        g.add(pleat);
      }
    }
  } else if (kind === 'book_set') {
    const booksGlb = cloneBooksGlb();
    if (booksGlb) {
      booksGlb.scale.setScalar(0.76);
      g.add(booksGlb);
    }
  } else if (kind === 'wooden_stool') {
    g.add(getContactShadow(0.28));
    const stoolGlb = cloneStoolGlb();
    if (stoolGlb) {
      stoolGlb.scale.setScalar(1.04);
      g.add(stoolGlb);
    }
  } else if (kind === 'wheelchair') {
    g.add(getContactShadow(0.55));
    const chairGlb = cloneWheelchairGlb();
    if (chairGlb) {
      g.add(chairGlb);
    }
  } else if (kind === 'sofa') {
    g.add(getContactShadow(1.06));
    const sofaGlb = variant % 2 === 1 ? cloneOldSofaGlb() ?? cloneSofaGlb() : cloneSofaGlb();
    if (sofaGlb) {
      sofaGlb.scale.setScalar(variant % 2 === 1 ? 0.92 : 0.68);
      g.add(sofaGlb);
    }
  } else if (kind === 'wooden_table') {
    g.add(getContactShadow(0.84));
    const tableGlb = cloneWoodenTableGlb();
    if (tableGlb) {
      // Native WoodenTable_03 height is 0.83m -> 0.94 scale = 0.78m matching candles/books exactly
      tableGlb.scale.set(1.05, 0.94, 1.05);
      g.add(tableGlb);
    }
  } else if (kind === 'sledgehammer_prop') {
    const sledge = cloneSledgehammerGlb();
    if (sledge) {
      sledge.scale.setScalar(1.05);
      sledge.rotation.set(0.24, 0, -0.18);
      sledge.position.y = 0.42;
      g.add(sledge);
    }
  } else if (kind === 'spare_torch') {
    const torch = cloneTorchGlb();
    if (torch) {
      torch.scale.setScalar(1.15);
      torch.rotation.set(0, 0.4, Math.PI / 2);
      torch.position.y = variant === 0 ? 0.81 : 0.04;
      g.add(torch);
    }
  } else if (kind === 'old_door_leaning') {
    const door = cloneOldDoorGlb();
    if (door) {
      door.scale.setScalar(0.92);
      door.rotation.x = -0.14;
      door.position.set(0, 0, 0.06);
      g.add(door);
    }
  }

  return g;
}

export function createFallingCansMesh(): THREE.Group {
  const g = new THREE.Group();
  const canMat = new THREE.MeshStandardMaterial({ color: 0x8f9499, metalness: 0.85, roughness: 0.32 });
  const labelMat = new THREE.MeshStandardMaterial({ color: 0x6f3932, roughness: 0.75 });
  const coords = [
    [-0.18, 0, 0],
    [0, 0, 0.05],
    [0.18, 0, -0.04],
    [-0.09, 0.16, 0.02],
    [0.10, 0.16, 0.02],
    [0, 0.32, 0.02],
  ];
  coords.forEach(([x, y, z], idx) => {
    const canGlb = cloneCanGlb();
    let can: THREE.Object3D;
    if (canGlb) {
      canGlb.rotation.y = idx * 0.9;
      can = canGlb;
    } else {
      const geo = new THREE.CylinderGeometry(0.068, 0.068, 0.16, 10);
      geo.translate(0, 0.08, 0);
      can = new THREE.Mesh(geo, idx % 2 === 0 ? canMat : labelMat);
    }
    can.position.set(x, y, z);
    can.userData.origPos = new THREE.Vector3(x, y, z);
    can.userData.scatterOffset = new THREE.Vector3(
      (idx - 2.5) * 0.24,
      0.07,
      (idx % 2 === 0 ? 1 : -1) * (0.26 + idx * 0.07)
    );
    g.add(can);
  });
  return g;
}

export function createBearTrapMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(getContactShadow(0.42));

  const pbr = getPbrTexturePack();
  const rustMat = new THREE.MeshStandardMaterial({
    color: pbr.metalRust ? 0x806a5c : 0x3a2c24,
    map: pbr.metalRust?.color ?? null,
    normalMap: pbr.metalRust?.normal ?? null,
    roughnessMap: pbr.metalRust?.roughness ?? null,
    metalness: 0.72,
    roughness: pbr.metalRust ? 0.88 : 0.62,
  });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0x625a52, metalness: 0.82, roughness: 0.38 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x4e3528, metalness: 0.52, roughness: 0.7 });

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 16), rustMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.03;
  g.add(baseRing);

  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.026, 0.06), rustMat);
  crossBar.position.y = 0.025;
  g.add(crossBar);

  // Center trigger pressure pan
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.024, 10), padMat);
  pan.position.y = 0.038;
  g.add(pan);

  // Pivoting toothed steel jaws (open flat when armed, snapped up vertically when sprung)
  for (const side of [-1, 1] as const) {
    const jawPivot = new THREE.Group();
    jawPivot.name = side < 0 ? 'jaw_left' : 'jaw_right';
    jawPivot.position.set(0, 0.04, 0);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.022, 6, 12, Math.PI), rustMat);
    arc.rotation.x = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    arc.rotation.z = side < 0 ? 0 : Math.PI;
    jawPivot.add(arc);
    for (let i = 1; i <= 5; i++) {
      const a = (i / 6) * Math.PI;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 4), teethMat);
      tooth.position.set(Math.cos(a) * 0.27, 0.032, side * Math.sin(a) * 0.27);
      jawPivot.add(tooth);
    }
    g.add(jawPivot);
  }
  return g;
}

export function createExteriorEscapeBackdrop(
  cellSize: number,
  centerX = 8 * cellSize,
  mapHeight = 14
): THREE.Group {
  const g = new THREE.Group();
  const baseZ = mapHeight * cellSize;

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x16221a, roughness: 0.96, metalness: 0.02 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.72, metalness: 0.08 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.44, metalness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x2a1f18, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x111d16, roughness: 0.95 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.95 });

  // Wet moonlit lawn outside the front door
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(36, 26), grassMat);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(centerX, -0.05, baseZ + 11.5);
  g.add(lawn);

  // Cobblestone walkway straight toward the wrought-iron driveway gate
  const path = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 16), stoneMat);
  path.position.set(centerX, -0.02, baseZ + 7.2);
  g.add(path);

  // Front porch steps + roof overhang
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 3.2), woodMat);
  porchDeck.position.set(centerX, 0.02, baseZ + 0.9);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.22, 3.5), woodMat);
  porchRoof.position.set(centerX, 3.55, baseZ + 1.0);
  g.add(porchDeck, porchRoof);
  for (const px of [-3.1, 3.1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.55, 0.24), woodMat);
    post.position.set(centerX + px, 1.78, baseZ + 2.35);
    g.add(post);
  }

  // Stone gate pillars & open iron gate
  for (const gx of [-2.4, 2.4]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.6, 0.65), stoneMat);
    pillar.position.set(centerX + gx, 1.3, baseZ + 12.2);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.18, 0.8), stoneMat);
    cap.position.set(centerX + gx, 2.68, baseZ + 12.2);
    g.add(pillar, cap);
    const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.08), ironMat);
    gateLeaf.position.set(centerX + gx + (gx < 0 ? -0.9 : 0.9), 1.05, baseZ + 11.4);
    gateLeaf.rotation.y = gx < 0 ? 1.15 : -1.15;
    g.add(gateLeaf);
  }

  // Iron perimeter fence pickets
  for (let i = -8; i <= 8; i++) {
    if (Math.abs(i) < 2) continue;
    const fx = centerX + i * 1.45;
    const picket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.85, 6), ironMat);
    picket.position.set(fx, 0.92, baseZ + 12.2);
    g.add(picket);
  }

  // Towering moonlit pine silhouettes framing the escape lane
  const treeCoords = [
    [-7.5, 4.5, 1.15],
    [7.8, 5.2, 1.25],
    [-9.2, 11.5, 1.4],
    [9.4, 12.0, 1.32],
    [-5.8, 17.5, 1.5],
    [6.1, 18.0, 1.45],
    [-12.5, 18.8, 1.6],
    [12.8, 19.2, 1.55],
  ];
  for (const [tx, tz, sc] of treeCoords) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.34 * sc, 3.2 * sc, 6), trunkMat);
    trunk.position.set(centerX + tx, 1.6 * sc, baseZ + tz);
    g.add(trunk);
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((2.1 - k * 0.45) * sc, (3.4 - k * 0.5) * sc, 7), pineMat);
      cone.position.set(centerX + tx, (3.4 + k * 1.9) * sc, baseZ + tz);
      g.add(cone);
    }
  }

  return g;
}

// =========================================================================
// DUAL FIRST-PERSON HAND RIGS (Exact Mournhouse Reference Composition!)
// Left hand: weathered knit sleeve + hand + knurled steel flashlight (infinite warm beam)
// Right hand: dark jacket sleeve + hand pinching currently equipped item
// =========================================================================

let cachedKnurlTex: THREE.CanvasTexture | null = null;
let cachedKnurlBump: THREE.CanvasTexture | null = null;
let cachedKnitTex: THREE.CanvasTexture | null = null;
let cachedKnitBump: THREE.CanvasTexture | null = null;
let cachedPlayerSkinTex: THREE.CanvasTexture | null = null;

function getKnurlTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (cachedKnurlTex && cachedKnurlBump) return { map: cachedKnurlTex, bump: cachedKnurlBump };
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#4e4b45';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 256, 256);

  // Crisp diamond knurling ridges + weathered steel wear
  for (let i = -256; i < 512; i += 10) {
    ctx.strokeStyle = 'rgba(26,24,20,0.68)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    bctx.strokeStyle = '#d8d8d8';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(i + 4, 0);
    bctx.lineTo(i + 260, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(i + 252, 0);
    bctx.lineTo(i - 4, 256);
    bctx.stroke();
  }
  // Subtle patina scuffs
  for (let s = 0; s < 48; s++) {
    const sx = (s * 73) % 256;
    const sy = (s * 139) % 256;
    ctx.fillStyle = s % 3 === 0 ? 'rgba(130,122,106,0.28)' : 'rgba(24,20,16,0.28)';
    ctx.fillRect(sx, sy, 14 + (s % 18), 3);
  }
  cachedKnurlTex = new THREE.CanvasTexture(c);
  cachedKnurlTex.colorSpace = THREE.SRGBColorSpace;
  cachedKnurlTex.wrapS = cachedKnurlTex.wrapT = THREE.RepeatWrapping;
  cachedKnurlTex.repeat.set(2, 1);

  cachedKnurlBump = new THREE.CanvasTexture(bc);
  cachedKnurlBump.wrapS = cachedKnurlBump.wrapT = THREE.RepeatWrapping;
  cachedKnurlBump.repeat.set(2, 1);
  return { map: cachedKnurlTex, bump: cachedKnurlBump };
}

function getKnitSleeveTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (cachedKnitTex && cachedKnitBump) return { map: cachedKnitTex, bump: cachedKnitBump };
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#33312d';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(18,17,15,0.52)' : 'rgba(92,88,80,0.28)';
    ctx.fillRect(x, 0, 4, 256);
    bctx.fillStyle = x % 16 === 0 ? '#2b2b2b' : '#c8c8c8';
    bctx.fillRect(x, 0, 4, 256);
    for (let y = 0; y < 256; y += 10) {
      ctx.fillStyle = 'rgba(20,18,16,0.25)';
      ctx.fillRect(x, y, 6, 2);
      bctx.fillStyle = '#3a3a3a';
      bctx.fillRect(x, y, 6, 2);
    }
  }
  cachedKnitTex = new THREE.CanvasTexture(c);
  cachedKnitTex.colorSpace = THREE.SRGBColorSpace;
  cachedKnitTex.wrapS = cachedKnitTex.wrapT = THREE.RepeatWrapping;
  cachedKnitTex.repeat.set(3, 2);

  cachedKnitBump = new THREE.CanvasTexture(bc);
  cachedKnitBump.wrapS = cachedKnitBump.wrapT = THREE.RepeatWrapping;
  cachedKnitBump.repeat.set(3, 2);
  return { map: cachedKnitTex, bump: cachedKnitBump };
}

function getPlayerSkinTexture(): THREE.CanvasTexture {
  if (cachedPlayerSkinTex) return cachedPlayerSkinTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#c7ab97');
  grad.addColorStop(0.55, '#b69783');
  grad.addColorStop(1, '#987a68');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle pores, knuckle mottling, and faint grime (avoids flat orange plastic look)
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(88,66,56,0.10)' : 'rgba(218,196,182,0.08)';
    ctx.beginPath();
    ctx.arc((i * 59) % 256, (i * 97) % 256, 5 + (i % 12), 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint tendon/vein lines
  ctx.strokeStyle = 'rgba(78,66,68,0.16)';
  ctx.lineWidth = 2;
  for (let v = 0; v < 5; v++) {
    ctx.beginPath();
    ctx.moveTo(32 + v * 46, 0);
    ctx.quadraticCurveTo(40 + v * 46, 128, 28 + v * 46, 256);
    ctx.stroke();
  }
  // Subtle horizontal knuckle creases
  ctx.strokeStyle = 'rgba(80,58,48,0.18)';
  ctx.lineWidth = 1.5;
  for (const ky of [68, 134, 198]) {
    ctx.beginPath();
    ctx.moveTo(18, ky);
    ctx.quadraticCurveTo(128, ky + 6, 238, ky);
    ctx.stroke();
  }
  cachedPlayerSkinTex = new THREE.CanvasTexture(c);
  cachedPlayerSkinTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPlayerSkinTex;
}

function createSculptedFinger(
  len: number,
  rad: number,
  skinMat: THREE.Material,
  nailMat: THREE.Material,
  curlMid: number,
  curlTip = curlMid * 0.78
): THREE.Group {
  const g = new THREE.Group();
  const seg1Len = len * 0.44;
  const seg2Len = len * 0.31;
  const seg3Len = len * 0.25;

  // Rounded knuckle cap at base
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.06, 10, 8), skinMat);
  knuckle.scale.set(1.0, 0.94, 1.05);
  g.add(knuckle);

  // Proximal phalanx
  const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(rad, seg1Len * 0.62, 5, 10), skinMat);
  s1.position.set(0, 0, -seg1Len * 0.5);
  s1.rotation.x = Math.PI / 2;
  g.add(s1);

  // Middle phalanx joint
  const j2 = new THREE.Group();
  j2.position.set(0, 0, -seg1Len);
  j2.rotation.x = curlMid;
  const pip = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.94, 8, 7), skinMat);
  j2.add(pip);
  const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.9, seg2Len * 0.58, 5, 10), skinMat);
  s2.position.set(0, 0, -seg2Len * 0.5);
  s2.rotation.x = Math.PI / 2;
  j2.add(s2);

  // Distal phalanx joint + rounded oval fingernail
  const j3 = new THREE.Group();
  j3.position.set(0, 0, -seg2Len);
  j3.rotation.x = curlTip;
  const s3 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.8, seg3Len * 0.56, 5, 10), skinMat);
  s3.position.set(0, 0, -seg3Len * 0.48);
  s3.rotation.x = Math.PI / 2;
  j3.add(s3);

  const nail = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.54, 8, 6), nailMat);
  nail.scale.set(0.95, 0.24, 1.25);
  nail.position.set(0, rad * 0.68, -seg3Len * 0.72);
  j3.add(nail);

  j2.add(j3);
  g.add(j2);
  return g;
}

export interface LeftFlashlightRig {
  root: THREE.Group;
  lensGlow: THREE.Mesh;
}

export function createLeftFlashlightHandRig(): LeftFlashlightRig {
  const root = new THREE.Group();
  root.userData.shared = true;

  const knurl = getKnurlTextures();
  const knit = getKnitSleeveTextures();
  const skinTex = getPlayerSkinTexture();

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    bumpMap: skinTex,
    bumpScale: 0.004,
    color: 0xb79986,
    emissive: 0x1a130f,
    emissiveIntensity: 0.16,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xc8b2a4,
    emissive: 0x120d0a,
    emissiveIntensity: 0.08,
    roughness: 0.44,
    metalness: 0.02,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: knit.map,
    bumpMap: knit.bump,
    bumpScale: 0.02,
    color: 0x33302c,
    emissive: 0x080706,
    emissiveIntensity: 0.08,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    map: knurl.map,
    bumpMap: knurl.bump,
    bumpScale: 0.022,
    color: 0x767268,
    emissive: 0x12100c,
    emissiveIntensity: 0.12,
    roughness: 0.4,
    metalness: 0.82,
    envMapIntensity: 0.52,
  });
  const headMetalMat = new THREE.MeshStandardMaterial({
    color: 0x6b665d,
    emissive: 0x100e0a,
    emissiveIntensity: 0.12,
    roughness: 0.32,
    metalness: 0.86,
    envMapIntensity: 0.56,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb49252,
    emissive: 0x1d160b,
    emissiveIntensity: 0.14,
    roughness: 0.3,
    metalness: 0.86,
  });
  const switchMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.58, metalness: 0.28 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });

  // Knurled vintage steel flashlight aimed slightly inward toward center hallway
  const gripGroup = new THREE.Group();
  gripGroup.rotation.set(0.12, -0.34, -0.14);

  const profilePts = [
    new THREE.Vector2(0.0, -0.155),
    new THREE.Vector2(0.03, -0.15),
    new THREE.Vector2(0.032, -0.135),
    new THREE.Vector2(0.0285, -0.124),
    new THREE.Vector2(0.029, 0.032),
    new THREE.Vector2(0.034, 0.048),
    new THREE.Vector2(0.046, 0.088),
    new THREE.Vector2(0.053, 0.124),
    new THREE.Vector2(0.055, 0.15),
    new THREE.Vector2(0.048, 0.155),
  ];
  const torchGeo = new THREE.LatheGeometry(profilePts, 24);
  torchGeo.rotateX(-Math.PI / 2); // Map +Y to -Z so lens faces forward
  gripGroup.add(new THREE.Mesh(torchGeo, steelMat));

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.052, 22), headMetalMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.13;
  gripGroup.add(bezel);

  for (const rz of [0.108, 0.124, -0.056]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rz < 0 ? 0.0335 : 0.0302, 0.0038, 8, 22), brassMat);
    ring.position.z = rz;
    gripGroup.add(ring);
  }

  const lensGlow = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), lensMat);
  lensGlow.position.z = -0.158;
  lensGlow.rotation.y = Math.PI;
  gripGroup.add(lensGlow);

  const switchBase = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.044), headMetalMat);
  switchBase.position.set(0, 0.032, -0.022);
  const switchBtn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.02), switchMat);
  switchBtn.position.set(0, 0.038, -0.029);
  gripGroup.add(switchBase, switchBtn);

  // Left proportional sculpted hand gripping the torch barrel tightly (no gap, thumb on top switch)
  const hand = new THREE.Group();

  // Slimmer rounded palm pressed flush against the left side of the 0.029m barrel
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), skinMat);
  palm.scale.set(0.62, 0.74, 1.08);
  palm.position.set(-0.044, -0.006, 0.008);
  palm.rotation.z = 0.24;
  hand.add(palm);

  // Subtle thenar thumb mound smoothly bridging palm to thumb base
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), skinMat);
  thenar.scale.set(0.84, 0.8, 1.15);
  thenar.position.set(-0.031, 0.017, 0.022);
  hand.add(thenar);

  // Slim tapered wrist leading seamlessly into knit cuff (trailing down off bottom-left corner)
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.064, 6, 12), skinMat);
  wrist.position.set(-0.065, -0.032, 0.072);
  wrist.rotation.set(Math.PI / 2 - 0.24, 0, -0.34);
  hand.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.039, 0.09, 16), sleeveMat);
  cuff.position.set(-0.092, -0.062, 0.136);
  cuff.rotation.set(Math.PI / 2 - 0.28, 0, -0.38);
  hand.add(cuff);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.058, 0.42, 16), sleeveMat);
  forearm.position.set(-0.18, -0.15, 0.335);
  forearm.rotation.set(Math.PI / 2 - 0.3, 0, -0.4);
  hand.add(forearm);

  // Slim thumb curving directly onto the top switch button
  const thumb = createSculptedFinger(0.068, 0.0094, skinMat, nailMat, 0.3, 0.18);
  thumb.position.set(-0.021, 0.027, 0.02);
  thumb.rotation.set(-0.14, -0.36, -0.22);
  hand.add(thumb);

  // Four slim articulated fingers curled tightly around the underside and right face of the barrel
  const leftFingers: Array<[number, number, number, number, number, number]> = [
    [-0.015, -0.028, -0.028, 0.082, 0.0086, 1.06],
    [-0.014, -0.03, -0.009, 0.088, 0.0089, 1.12],
    [-0.015, -0.03, 0.01, 0.082, 0.0085, 1.16],
    [-0.017, -0.029, 0.028, 0.068, 0.0077, 1.18],
  ];
  leftFingers.forEach(([fx, fy, fz, fl, fr, curl]) => {
    const f = createSculptedFinger(fl, fr, skinMat, nailMat, curl, curl * 0.88);
    f.position.set(fx, fy, fz);
    f.rotation.set(0.32, -Math.PI / 2 - 0.04, 0.38);
    hand.add(f);
  });

  gripGroup.add(hand);
  root.add(gripGroup);
  return { root, lensGlow };
}

export interface RightHeldRig {
  root: THREE.Group;
  itemMount: THREE.Group;
}

export function createRightHeldHandRig(): RightHeldRig {
  const root = new THREE.Group();
  root.userData.shared = true;

  const knit = getKnitSleeveTextures();
  const skinTex = getPlayerSkinTexture();
  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    bumpMap: skinTex,
    bumpScale: 0.004,
    color: 0xb79986,
    emissive: 0x1a130f,
    emissiveIntensity: 0.16,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xc8b2a4,
    emissive: 0x120d0a,
    emissiveIntensity: 0.08,
    roughness: 0.44,
    metalness: 0.02,
  });
  const cuffTrimMat = new THREE.MeshStandardMaterial({
    map: knit.map,
    bumpMap: knit.bump,
    bumpScale: 0.02,
    color: 0x35312b,
    emissive: 0x080706,
    emissiveIntensity: 0.08,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.14,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    map: knit.map,
    bumpMap: knit.bump,
    bumpScale: 0.018,
    color: 0x262420,
    emissive: 0x060606,
    emissiveIntensity: 0.06,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.14,
  });

  // Hand oriented naturally inward so player sees knuckles/thumb firmly gripping held tools/weapons
  const hand = new THREE.Group();
  hand.rotation.set(0.08, 0.34, 0.1);

  // Proportional anatomical palm & back of hand
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.037, 14, 12), skinMat);
  palm.scale.set(0.62, 0.78, 1.08);
  palm.position.set(0.033, -0.006, 0.008);
  palm.rotation.z = -0.22;
  hand.add(palm);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), skinMat);
  thenar.scale.set(0.84, 0.8, 1.12);
  thenar.position.set(0.022, 0.018, 0.022);
  hand.add(thenar);

  // Slim wrist leading down into knit jacket cuff running smoothly off bottom-right corner
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.066, 6, 12), skinMat);
  wrist.position.set(0.062, -0.034, 0.074);
  wrist.rotation.set(Math.PI / 2 - 0.24, 0, 0.34);
  hand.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.04, 0.09, 16), cuffTrimMat);
  cuff.position.set(0.092, -0.065, 0.138);
  cuff.rotation.set(Math.PI / 2 - 0.28, 0, 0.38);
  hand.add(cuff);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.058, 0.42, 16), jacketMat);
  forearm.position.set(0.18, -0.155, 0.34);
  forearm.rotation.set(Math.PI / 2 - 0.3, 0, 0.4);
  hand.add(forearm);

  // Slim thumb curving around the inner/top edge of the gripped handle
  const thumb = createSculptedFinger(0.068, 0.0096, skinMat, nailMat, 0.56, 0.42);
  thumb.position.set(0.016, 0.027, 0.02);
  thumb.rotation.set(0.12, 0.44, 0.24);
  hand.add(thumb);

  // Four slim articulated fingers closing tightly around the handle pocket
  const rightFingers: Array<[number, number, number, number, number, number]> = [
    [0.019, 0.015, -0.026, 0.08, 0.0086, 1.04],
    [0.022, -0.004, -0.01, 0.086, 0.0089, 1.1],
    [0.022, -0.021, 0.008, 0.08, 0.0085, 1.14],
    [0.02, -0.035, 0.025, 0.066, 0.0077, 1.16],
  ];
  rightFingers.forEach(([fx, fy, fz, fl, fr, curl]) => {
    const f = createSculptedFinger(fl, fr, skinMat, nailMat, curl, curl * 0.86);
    f.position.set(fx, fy, fz);
    f.rotation.set(0.16, Math.PI / 2 + 0.08, -0.14);
    hand.add(f);
  });

  // Item mount centered directly inside the closed fist grip pocket
  const itemMount = new THREE.Group();
  itemMount.position.set(-0.004, -0.002, -0.01);
  hand.add(itemMount);

  root.add(hand);
  return { root, itemMount };
}

export function createCandleMesh(lit: boolean): {
  group: THREE.Group;
  flame: THREE.Mesh;
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();
  const saucerMat = new THREE.MeshStandardMaterial({ color: 0x9b7738, metalness: 0.78, roughness: 0.36 });
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xe6dac1, roughness: 0.88, metalness: 0.0 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.024, 14), saucerMat);
  saucer.position.y = 0.012;
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.24, 12), waxMat);
  wax.position.y = 0.13;
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.032, 6),
    new THREE.MeshBasicMaterial({ color: 0x1a1510 })
  );
  wick.position.y = 0.265;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.11, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd27a })
  );
  flame.position.y = 0.315;
  flame.visible = lit;
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.016, 0.06, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff8e2 })
  );
  flameCore.position.y = -0.015;
  flame.add(flameCore);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffa840,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.y = 0.32;
  halo.visible = lit;
  group.add(saucer, wax, wick, flame, halo);
  return { group, flame, halo };
}

export interface DualFpHandsRig {
  root: THREE.Group;
  itemMount: THREE.Group;
  usesGlbHands: boolean;
  getTorchLensCameraPos: (out: THREE.Vector3) => THREE.Vector3;
  update: (opts: {
    visible: boolean;
    timeSec: number;
    bobPhase: number;
    screenShake: number;
    rightHandShowAmt: number;
    swingLift: number;
  }) => void;
}

export function createDualFpHandsRig(): DualFpHandsRig {
  // Dedicated sculpted anatomical first-person hands (avoids fp_hands.glb's detached upper-arm/elbow stumps)
  const root = new THREE.Group();
  root.userData.shared = true;
  const leftRig = createLeftFlashlightHandRig();
  leftRig.root.position.set(-0.23, -0.20, -0.44);
  leftRig.root.scale.setScalar(1.0);
  const rightRig = createRightHeldHandRig();
  rightRig.root.position.set(0.25, -0.60, -0.42);
  rightRig.root.scale.setScalar(1.0);
  root.add(leftRig.root, rightRig.root);

  const _camInvFallback = new THREE.Matrix4();
  const getTorchLensCameraPos = (out: THREE.Vector3): THREE.Vector3 => {
    root.updateMatrixWorld(true);
    leftRig.lensGlow.getWorldPosition(out);
    if (root.parent) {
      _camInvFallback.copy(root.parent.matrixWorld).invert();
      out.applyMatrix4(_camInvFallback);
    }
    return out;
  };

  const update: DualFpHandsRig['update'] = ({
    visible,
    timeSec,
    bobPhase,
    screenShake,
    rightHandShowAmt,
    swingLift,
  }) => {
    root.visible = visible;
    if (!visible) return;
    const breathL = Math.sin(timeSec * 1.7) * 0.0035;
    const swayLX = Math.cos(bobPhase * 0.5) * 0.005;
    const swayLY = Math.sin(bobPhase) * 0.007 + breathL;
    leftRig.root.position.set(-0.23 + swayLX, -0.20 + swayLY, -0.44);
    leftRig.root.rotation.x = screenShake > 0.05 ? Math.sin(timeSec * 26) * 0.032 : 0;

    rightRig.root.visible = rightHandShowAmt > 0.03;
    if (rightRig.root.visible) {
      const breathR = Math.sin(timeSec * 1.7 + 1.1) * 0.0035;
      const baseRY = THREE.MathUtils.lerp(-0.60, -0.22, rightHandShowAmt);
      rightRig.root.position.set(
        0.25 + Math.cos(bobPhase * 0.5 + 0.6) * 0.006,
        baseRY + Math.sin(bobPhase + 0.5) * 0.009 + swingLift + breathR,
        -0.42 - swingLift * 0.36
      );
      rightRig.root.rotation.x = screenShake > 0.05 ? Math.sin(timeSec * 24) * 0.038 : 0;
    }
  };

  return { root, itemMount: rightRig.itemMount, usesGlbHands: true, getTorchLensCameraPos, update };
}
