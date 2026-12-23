import * as THREE from 'three';
import { EntityMode, ItemId, LockStatus } from './types';
import { TextureBundle } from './textures3d';
import type { DecorPropKind } from './map';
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

  // RIGHT HAND: Brutal weathered dark oak NAIL-STUDDED BAT with iron bands & dried crimson stain!
  const batGroup = new THREE.Group();
  batGroup.position.set(0.01, -0.58, 0.34);
  batGroup.rotation.x = Math.PI / 2 - 0.14;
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
  const ironBandMat = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.88, roughness: 0.34 });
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

  return { root, body, head, leftArm, rightArm, eyeMat, update };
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

  // Heavy chained brass padlock
  const padlock = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd0a24a, metalness: 0.82, roughness: 0.28 });
  const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.1), brassMat);
  lockBody.position.set(0, height * 0.5, 0.12);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 8, 12, Math.PI), ironMat);
  shackle.position.set(0, height * 0.5 + 0.13, 0.12);
  // Hanging chain links across center
  for (let i = -3; i <= 3; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 10), ironMat);
    link.position.set(i * 0.12, height * 0.51, 0.09);
    link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
    padlock.add(link);
  }
  padlock.add(lockBody, shackle);
  group.add(padlock);

  const deadbolt = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.1, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xbcc6d0, metalness: 0.88, roughness: 0.24 })
  );
  deadbolt.position.set(width * 0.22, height * 0.31, 0.07);
  group.add(deadbolt);

  const keypadBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.34, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.5, metalness: 0.55 })
  );
  keypadBox.position.set(width * 0.58, height * 0.52, 0.08);
  group.add(keypadBox);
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

export function createFixtureMesh(type: string, opened: boolean, textures?: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const woodMap = textures?.mahogany ?? null;
  const woodBump = textures?.mahoganyBump ?? null;
  const darkWood = new THREE.MeshStandardMaterial({
    color: woodMap ? 0x6a4e3b : 0x24160e,
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: woodBump ? 0.024 : 0,
    roughness: 0.76,
    metalness: 0.04,
  });
  const trimWood = new THREE.MeshStandardMaterial({
    color: woodMap ? 0x453124 : 0x160d08,
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: woodBump ? 0.028 : 0,
    roughness: 0.84,
    metalness: 0.03,
  });
  const rotWood = new THREE.MeshStandardMaterial({
    color: woodMap ? 0x7b5f47 : 0x2f2015,
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: woodBump ? 0.032 : 0,
    roughness: 0.82,
    metalness: 0.02,
  });
  const cavityMat = new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.98 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.72, roughness: 0.52 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9b7738, metalness: 0.82, roughness: 0.36 });

  if (type === 'wardrobe') {
    g.add(getContactShadow(0.78));
    // Raised rotting oak cabinet on clawed corner legs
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
    g.add(getContactShadow(1.18));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.11, 1.34), darkWood);
    frame.position.y = 0.44;
    frame.castShadow = true;
    g.add(frame);
    // Dark oak box-spring underside & valance skirt so hiding beneath the bed looks dark & claustrophobic
    const underside = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.04, 1.26), trimWood);
    underside.position.y = 0.375;
    g.add(underside);
    const legGeo = new THREE.CylinderGeometry(0.05, 0.038, 0.44, 6);
    for (const lx of [-0.88, 0.88]) {
      for (const lz of [-0.58, 0.58]) {
        const leg = new THREE.Mesh(legGeo, trimWood);
        leg.position.set(lx, 0.22, lz);
        g.add(leg);
      }
    }
    // Grime-yellowed stained mattress
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.84, 0.19, 1.24),
      new THREE.MeshStandardMaterial({ color: 0x7a7160, roughness: 0.96 })
    );
    mattress.position.y = 0.59;
    g.add(mattress);

    // Molded mildew-charcoal tattered quilt + dark dried bloodstain
    const quiltMat = new THREE.MeshStandardMaterial({ color: 0x35372d, roughness: 0.97 });
    const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.21, 1.28), quiltMat);
    quilt.position.set(0.24, 0.605, 0.01);
    quilt.rotation.y = 0.025;
    const stain = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.012, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x340e0f, roughness: 0.92 })
    );
    stain.position.set(0.08, 0.715, -0.14);
    stain.rotation.y = 0.3;
    // Hanging torn edge over right side
    const drape = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.04), quiltMat);
    drape.position.set(0.28, 0.48, 0.64);
    drape.rotation.z = -0.04;
    g.add(quilt, stain, drape);

    // Crooked grime-stained pillows
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0x867e6d, roughness: 0.94 });
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), pillowMat);
    p1.scale.set(0.82, 0.3, 1.02);
    p1.position.set(-0.62, 0.72, -0.32);
    p1.rotation.y = 0.14;
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), pillowMat);
    p2.scale.set(0.8, 0.28, 1.0);
    p2.position.set(-0.58, 0.72, 0.33);
    p2.rotation.y = -0.18;
    g.add(p1, p2);

    // Slatted Victorian rotting headboard (with one crooked slat) & rusted iron caps
    const headRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 1.36), trimWood);
    headRailTop.position.set(-0.92, 1.24, 0);
    const headRailMid = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 1.32), darkWood);
    headRailMid.position.set(-0.92, 0.62, 0);
    const footRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 1.36), trimWood);
    footRail.position.set(0.92, 0.7, 0);
    g.add(headRailTop, headRailMid, footRail);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.08), rotWood);
      slat.position.set(-0.92, 0.92, s * 0.23);
      if (s === 1) slat.rotation.x = 0.07; // crooked loose slat
      g.add(slat);
    }
    for (const pz of [-0.66, 0.66]) {
      const hp = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 1.36, 8), trimWood);
      hp.position.set(-0.92, 0.68, pz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), metalMat);
      cap.position.set(-0.92, 1.38, pz);
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.78, 8), trimWood);
      fp.position.set(0.92, 0.39, pz);
      const fCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), metalMat);
      fCap.position.set(0.92, 0.8, pz);
      g.add(hp, cap, fp, fCap);
    }
  } else if (type === 'table') {
    // Scratched oak hiding table with recessed half-open drawers & eerie tabletop props
    g.add(getContactShadow(1.08));
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 1.04), rotWood);
    top.position.y = 0.78;
    top.castShadow = true;
    g.add(top);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 0.88), trimWood);
    apron.position.y = 0.68;
    g.add(apron);
    // Left recessed drawer closed, right drawer pulled crookedly open!
    const lDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.04), darkWood);
    lDrawer.position.set(-0.42, 0.68, 0.445);
    const lPull = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), brassMat);
    lPull.position.set(-0.42, 0.68, 0.475);
    const rDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.24), darkWood);
    rDrawer.position.set(0.42, 0.68, 0.52);
    rDrawer.rotation.y = -0.05;
    const rVoid = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.18), cavityMat);
    rVoid.position.set(0, 0.04, -0.01);
    const rPull = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), brassMat);
    rPull.position.set(0, 0, 0.13);
    rDrawer.add(rVoid, rPull);
    g.add(lDrawer, lPull, rDrawer);

    const legGeo = new THREE.CylinderGeometry(0.05, 0.032, 0.76, 7);
    for (const lx of [-0.8, 0.8]) {
      for (const lz of [-0.4, 0.4]) {
        const leg = new THREE.Mesh(legGeo, trimWood);
        leg.position.set(lx, 0.38, lz);
        g.add(leg);
      }
    }
    // Torn stained journal page, tilted empty dark bottle, melted wax candle stub
    const page = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.012, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x998b70, roughness: 0.94 })
    );
    page.position.set(-0.44, 0.828, -0.08);
    page.rotation.y = 0.34;
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.048, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x243326, roughness: 0.22, metalness: 0.1 })
    );
    bottle.position.set(0.26, 0.86, -0.18);
    bottle.rotation.z = Math.PI / 2 - 0.1;
    bottle.rotation.y = 0.4;
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.035, 8), brassMat);
    holder.position.set(0.56, 0.84, 0.1);
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.026, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xc8b99b, roughness: 0.88 })
    );
    candle.position.set(0.56, 0.9, 0.1);
    candle.rotation.z = 0.08;
    g.add(page, bottle, holder, candle);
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
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2f, roughness: 0.92 });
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
    const chestMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1f, roughness: 0.86 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.66), chestMat);
    body.position.y = 0.28;
    g.add(body);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.7), metalMat);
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
    // Big Granny-style Victorian chest of drawers (1.36m wide × 1.18m tall × 0.70m deep)
    g.add(getContactShadow(0.86));
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.12, 0.7), rotWood);
    cabinet.position.y = 0.56;
    cabinet.castShadow = true;
    g.add(cabinet);
    // Molded baseboard plinth & overhanging dark walnut top ledge
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 0.74), trimWood);
    plinth.position.y = 0.045;
    const topLedge = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.78), trimWood);
    topLedge.position.y = 1.14;
    const backLip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.06), trimWood);
    backLip.position.set(0, 1.22, -0.34);
    g.add(plinth, topLedge, backLip);

    // Helper for ornate antique brass bail pull handle
    const addPull = (parent: THREE.Object3D, px: number, py: number, pz: number) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.016), brassMat);
      plate.position.set(px, py, pz);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.022), brassMat);
      bar.position.set(px, py - 0.014, pz + 0.022);
      parent.add(plate, bar);
    };

    // Bottom & top heavy fixed drawer fronts with bevel insets
    for (const dy of [0.27, 0.93]) {
      const df = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.25, 0.055), darkWood);
      df.position.set(0, dy, 0.36);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.02), trimWood);
      inset.position.set(0, 0, 0.025);
      df.add(inset);
      addPull(df, -0.32, 0, 0.036);
      addPull(df, 0.32, 0, 0.036);
      g.add(df);
    }

    // Deep pitch-dark open drawer cavity
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.18), cavityMat);
    cavity.position.set(0, 0.6, 0.28);
    g.add(cavity);

    // Wide heavy sliding interactive middle drawer tray (matches DRAWER_TRAY_OFFSET = 0.34 tiles!)
    const tray = new THREE.Group();
    tray.name = 'drawer_tray';
    tray.position.set(0, 0.6, opened ? 0.56 : 0.02);
    const front = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.25, 0.06), darkWood);
    front.position.set(0, 0, 0.34);
    const fInset = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.02), trimWood);
    fInset.position.set(0, 0, 0.028);
    front.add(fInset);
    addPull(front, -0.32, 0, 0.04);
    addPull(front, 0.32, 0, 0.04);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.21, 0.6), trimWood);
    sideL.position.set(-0.56, -0.01, 0.05);
    const sideR = sideL.clone();
    sideR.position.x = 0.56;
    const trayBack = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 0.04), trimWood);
    trayBack.position.set(0, -0.01, -0.24);
    const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.58), cavityMat);
    trayBottom.position.set(0, -0.095, 0.05);
    tray.add(front, sideL, sideR, trayBack, trayBottom);
    g.add(tray);
  } else if (type === 'dig_spot') {
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.98 });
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

  const isUprightProp = itemId === 'glass_bottle' || itemId === 'battery';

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
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.025, 0.42, 8), woodMat);
      prop.add(handle);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.045, 8), steelMat);
      collar.position.y = 0.16;
      prop.add(collar);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.052), steelMat);
      neck.position.set(0.01, 0.2, 0);
      prop.add(neck);
      const poll = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.07, 8), steelMat);
      poll.rotation.z = Math.PI / 2;
      poll.position.set(0.085, 0.2, 0);
      prop.add(poll);
      const clawL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.026, 0.018), steelMat);
      clawL.position.set(-0.07, 0.19, 0.016);
      clawL.rotation.z = 0.34;
      const clawR = clawL.clone();
      clawR.position.z = -0.016;
      prop.add(clawL, clawR);
      break;
    }
    case 'crowbar': {
      // Flaking red iron crowbar matching material sheet!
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
      // Detailed ornate skeleton keys matching material sheet!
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

  if (kind === 'dining_table') {
    g.add(getContactShadow(1.55));
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.1, 1.24), darkWood);
    top.position.y = 0.78;
    top.castShadow = true;
    top.receiveShadow = true;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.0), darkWood);
    apron.position.y = 0.7;
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.015, 0.44), velvetMat);
    runner.position.y = 0.836;
    g.add(top, apron, runner);
    const legGeo = new THREE.CylinderGeometry(0.06, 0.042, 0.78, 8);
    for (const lx of [-1.04, 1.04]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(legGeo, darkWood);
        leg.position.set(lx, 0.39, lz);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    // Ornate brass candelabra + dirty porcelain place settings + wine bottles
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.08, 10), brassMat);
    base.position.y = 0.88;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.28, 6), brassMat);
    stem.position.y = 1.04;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.022), brassMat);
    arm.position.y = 1.12;
    for (const cx of [-0.16, 0, 0.16]) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16 + (cx === 0 ? 0.05 : 0), 6), waxMat);
      candle.position.set(cx, 1.2 + (cx === 0 ? 0.025 : 0), 0);
      g.add(candle);
    }
    for (const px of [-0.62, 0.62]) {
      for (const pz of [-0.36, 0.36]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.022, 12), porcelainMat);
        plate.position.set(px, 0.842, pz);
        g.add(plate);
      }
    }
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.3, 8), glassGreenMat);
    bottle.position.set(0.36, 0.98, 0.16);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.1, 6), glassGreenMat);
    neck.position.set(0.36, 1.16, 0.16);
    const tipBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.26, 8), glassGreenMat);
    tipBottle.position.set(-0.4, 0.87, -0.1);
    tipBottle.rotation.z = Math.PI / 2;
    tipBottle.rotation.y = 0.55;
    g.add(base, stem, arm, bottle, neck, tipBottle);
  } else if (kind === 'grandfather_clock') {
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
  } else if (kind === 'nightstand') {
    // Full-scale bedside chest of drawers (0.72m wide x 0.74m tall x 0.54m deep)
    g.add(getContactShadow(0.48));
    const cavMat = new THREE.MeshStandardMaterial({ color: 0x090705, roughness: 0.98 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.52), darkWood);
    body.position.y = 0.36;
    body.castShadow = true;
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.58), agedWood);
    topLip.position.y = 0.72;
    g.add(body, topLip);
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.035), agedWood);
    dTop.position.set(0, 0.53, 0.265);
    const kTop = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), brassMat);
    kTop.position.set(0, 0.53, 0.295);
    const dBot = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.23, 0.24), agedWood);
    dBot.position.set(0.015, 0.23, 0.36);
    dBot.rotation.y = 0.07;
    const dVoid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.18), cavMat);
    dVoid.position.set(0, 0.08, -0.01);
    const kBot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), brassMat);
    kBot.position.set(0, 0, 0.135);
    dBot.add(dVoid, kBot);
    g.add(dTop, kTop, dBot);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.14, 8), brassMat);
    lamp.position.set(-0.1, 0.81, -0.05);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x7d6c53, roughness: 0.95 })
    );
    shade.position.set(-0.1, 0.98, -0.05);
    shade.rotation.z = 0.09;
    const note = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.009, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x9b8d72, roughness: 0.94 })
    );
    note.position.set(0.16, 0.75, 0.07);
    note.rotation.y = -0.35;
    g.add(lamp, shade, note);
  } else if (kind === 'chair') {
    // Full-scale carved high-back Victorian upholstered dining chair (0.54m × 0.54m × 1.14m)
    g.add(getContactShadow(0.42));
    const seatFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.065, 0.52), darkWood);
    seatFrame.position.y = 0.45;
    seatFrame.castShadow = true;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.46), velvetMat);
    cushion.position.y = 0.505;
    // Sculpted high-back stiles + arched carved crest rail + tufted oval medallion pad
    for (const bx of [-0.23, 0.23]) {
      const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.72, 8), darkWood);
      stile.position.set(bx, 0.78, -0.22);
      stile.rotation.x = -0.06;
      stile.castShadow = true;
      g.add(stile);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), brassMat);
      finial.position.set(bx, 1.15, -0.242);
      g.add(finial);
    }
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.095, 0.055), darkWood);
    crest.position.set(0, 1.1, -0.24);
    const backPadFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.048, 12), darkWood);
    backPadFrame.rotation.x = Math.PI / 2 - 0.06;
    backPadFrame.scale.set(1.0, 1.0, 1.38);
    backPadFrame.position.set(0, 0.82, -0.222);
    const backPad = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.056, 12), velvetMat);
    backPad.rotation.x = Math.PI / 2 - 0.06;
    backPad.scale.set(1.0, 1.0, 1.36);
    backPad.position.set(0, 0.82, -0.214);
    // Tapered front & splayed back legs + sturdy H-stretcher braces
    for (const lx of [-0.22, 0.22]) {
      const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.46, 8), darkWood);
      fLeg.position.set(lx, 0.23, 0.21);
      fLeg.castShadow = true;
      const bLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.47, 8), darkWood);
      bLeg.position.set(lx, 0.23, -0.21);
      bLeg.rotation.x = 0.08;
      bLeg.castShadow = true;
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.42), darkWood);
      sideRail.position.set(lx, 0.17, 0);
      g.add(fLeg, bLeg, sideRail);
    }
    const crossRail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.032, 0.032), darkWood);
    crossRail.position.set(0, 0.17, 0);
    g.add(seatFrame, cushion, crest, backPadFrame, backPad, crossRail);
  } else if (kind === 'chandelier') {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), brassMat);
    chain.position.y = 0.55;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 8, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    g.add(chain, ring);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b3,
      emissive: 0xffba5c,
      emissiveIntensity: 2.0,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), bulbMat);
      bulb.position.set(Math.cos(a) * 0.75, 0.14, Math.sin(a) * 0.75);
      g.add(bulb);
    }
  } else if (kind === 'piano') {
    // Upright Parlor Piano matching Ground Floor survey!
    g.add(getContactShadow(1.05));
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.38, 0.58), darkWood);
    cabinet.position.y = 0.69;
    cabinet.castShadow = true;
    const keyBed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.38), darkWood);
    keyBed.position.set(0, 0.74, 0.32);
    const ivoryKeys = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.05, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xddd4c0, roughness: 0.45 })
    );
    ivoryKeys.position.set(0, 0.84, 0.36);
    const blackKeyMat = new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.5 });
    for (let i = -5; i <= 5; i++) {
      if (i === 0 || i === 3) continue;
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.14), blackKeyMat);
      bk.position.set(i * 0.1, 0.875, 0.31);
      g.add(bk);
    }
    g.add(cabinet, keyBed, ivoryKeys);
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
  } else if (kind === 'crib') {
    // Full-scale Decaying Nursery Crib (1.56m x 0.96m x 1.12m)
    g.add(getContactShadow(0.92));
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.16, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x7e7464, roughness: 0.95 })
    );
    mattress.position.y = 0.48;
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x8b8170, roughness: 0.94 })
    );
    pillow.position.set(-0.5, 0.58, 0.05);
    pillow.rotation.y = 0.18;
    g.add(mattress, pillow);
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.45, 0.45]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.12, 0.09), agedWood);
        post.position.set(sx, 0.56, sz);
        post.castShadow = true;
        g.add(post);
      }
    }
    for (const sz of [-0.45, 0.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.07), agedWood);
      rail.position.set(0, 1.06, sz);
      g.add(rail);
      for (let i = -5; i <= 5; i++) {
        const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), agedWood);
        slat.position.set(i * 0.13, 0.75, sz);
        g.add(slat);
      }
    }
  } else if (kind === 'stove') {
    // Full-scale cast-iron Victorian kitchen range + flue pipe
    g.add(getContactShadow(0.82));
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.98, 0.84), ironMat);
    body.position.y = 0.49;
    body.castShadow = true;
    const splash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.12), ironMat);
    splash.position.set(0, 1.18, -0.36);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 10), ironMat);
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
    const rustTankMat = new THREE.MeshStandardMaterial({ color: 0x4b3f36, metalness: 0.62, roughness: 0.68 });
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
  } else if (kind === 'bookshelf_prop') {
    g.add(getContactShadow(0.75));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.24, 0.36), darkWood);
    frame.position.y = 1.12;
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);
    const spineColors = [0x4c2422, 0x26342a, 0x4c3f28, 0x2b2936, 0x593122, 0x36342e];
    for (let s = 0; s < 4; s++) {
      const sy = 0.38 + s * 0.44;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.34), agedWood);
      shelf.position.set(0, sy, 0.04);
      g.add(shelf);
      for (let b = 0; b < 9; b++) {
        const bh = 0.22 + ((s * 7 + b * 3) % 5) * 0.025;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.095, bh, 0.22),
          new THREE.MeshStandardMaterial({ color: spineColors[(s + b) % spineColors.length], roughness: 0.88 })
        );
        book.position.set(-0.56 + b * 0.135, sy + bh * 0.5 + 0.02, 0.08);
        book.rotation.z = b === 4 && s % 2 === 0 ? 0.16 : 0;
        g.add(book);
      }
    }
  } else if (kind === 'dresser') {
    // True Granny-style horror Chest of Drawers: recessed drawer fronts, pulled-open crooked drawer + cracked vanity mirror!
    g.add(getContactShadow(0.72));
    const cavMat = new THREE.MeshStandardMaterial({ color: 0x070504, roughness: 0.98 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.92, 0.48), darkWood);
    body.position.y = 0.48;
    body.castShadow = true;
    body.receiveShadow = true;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.08, 0.52), agedWood);
    plinth.position.y = 0.04;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.54), agedWood);
    top.position.y = 0.96;
    g.add(body, plinth, top);

    for (let r = 0; r < 3; r++) {
      const dy = 0.22 + r * 0.26;
      const isPulledOpen = r === 1;
      const isCrackedAjar = r === 2;
      const dz = isPulledOpen ? 0.34 : isCrackedAjar ? 0.275 : 0.245;
      const drawer = new THREE.Mesh(
        new THREE.BoxGeometry(1.08, 0.2, isPulledOpen ? 0.26 : 0.04),
        r === 1 ? darkWood : agedWood
      );
      drawer.position.set(isPulledOpen ? -0.015 : 0, dy, dz);
      if (isPulledOpen) drawer.rotation.y = 0.045;
      if (isCrackedAjar) drawer.rotation.y = -0.03;

      if (isPulledOpen) {
        const innerHole = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.18), cavMat);
        innerHole.position.set(0, 0.08, -0.02);
        const rag = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.035, 0.14),
          new THREE.MeshStandardMaterial({ color: 0x6f6858, roughness: 0.95 })
        );
        rag.position.set(-0.18, 0.09, 0.02);
        rag.rotation.y = 0.25;
        drawer.add(innerHole, rag);
      }

      const faceZ = isPulledOpen ? 0.14 : 0.026;
      for (const px of [-0.28, 0.28]) {
        const pull = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), brassMat);
        pull.position.set(px, 0, faceZ);
        drawer.add(pull);
      }
      g.add(drawer);
    }

    // Dusty tarnished & diagonally cracked vanity mirror + dusty apothecary bottle
    const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.98, 0.06), darkWood);
    mirrorFrame.position.set(0, 1.48, -0.18);
    mirrorFrame.rotation.z = -0.022;
    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.84),
      new THREE.MeshStandardMaterial({ color: 0x4b5154, metalness: 0.86, roughness: 0.34 })
    );
    mirrorGlass.position.set(0, 1.48, -0.145);
    mirrorGlass.rotation.z = -0.022;
    // Jagged dark mirror crack lines
    const crackMat = new THREE.MeshBasicMaterial({ color: 0x101112 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.012, 0.008), crackMat);
    c1.position.set(0.06, 1.56, -0.14);
    c1.rotation.z = 0.58;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.01, 0.008), crackMat);
    c2.position.set(-0.08, 1.42, -0.14);
    c2.rotation.z = -0.72;
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.044, 0.19, 8),
      new THREE.MeshStandardMaterial({ color: 0x2c3b2f, roughness: 0.28 })
    );
    bottle.position.set(0.44, 1.08, 0.1);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0x5c5345, roughness: 0.5 })
    );
    jar.position.set(-0.42, 1.05, 0.08);
    g.add(mirrorFrame, mirrorGlass, c1, c2, bottle, jar);
  } else if (kind === 'side_table') {
    // Hallway horror console drawer table with ajar drawer & dead-branch vase
    g.add(getContactShadow(0.48));
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.44), darkWood);
    top.position.y = 0.78;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.36), agedWood);
    apron.position.y = 0.68;
    const drawerFace = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.14), darkWood);
    drawerFace.position.set(0, 0.68, 0.2);
    drawerFace.rotation.y = 0.05;
    const dKnob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), brassMat);
    dKnob.position.set(0, 0.68, 0.28);
    g.add(top, apron, drawerFace, dKnob);
    const legGeo = new THREE.CylinderGeometry(0.03, 0.022, 0.76, 6);
    for (const lx of [-0.4, 0.4]) {
      for (const lz of [-0.15, 0.15]) {
        const leg = new THREE.Mesh(legGeo, darkWood);
        leg.position.set(lx, 0.38, lz);
        g.add(leg);
      }
    }
    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.072, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b403c, roughness: 0.48, metalness: 0.1 })
    );
    vase.position.set(-0.24, 0.92, 0);
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.28, 5), agedWood);
    twig.position.set(-0.22, 1.08, 0);
    twig.rotation.z = -0.25;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, 0.16, 6), brassMat);
    stick.position.set(0.24, 0.89, 0.03);
    g.add(vase, twig, stick);
  } else if (kind === 'barrels') {
    g.add(getContactShadow(0.88));
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x422b1a, roughness: 0.9 });
    const pos: Array<[number, number, number]> = [
      [-0.36, 0.42, -0.2],
      [0.34, 0.42, -0.16],
      [0.0, 0.42, 0.38],
    ];
    pos.forEach(([x, y, z]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.84, 12), barrelMat);
      b.position.set(x, y, z);
      b.castShadow = true;
      const h1 = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.018, 5, 12), ironMat);
      h1.rotation.x = Math.PI / 2;
      h1.position.set(x, 0.2, z);
      const h2 = h1.clone();
      h2.position.y = 0.64;
      g.add(b, h1, h2);
    });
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
    // Top 3 kitchen drawers
    for (let dx = -0.66; dx <= 0.66; dx += 0.66) {
      const dr = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.05), agedWood);
      dr.position.set(dx, 0.74, dx === 0 ? 0.4 : 0.35);
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), brassMat);
      k.position.set(0, 0, 0.035);
      dr.add(k);
      g.add(dr);
      // Lower cabinet doors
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
  } else if (kind === 'crate_stack') {
    g.add(getContactShadow(0.76));
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x4f3c29, roughness: 0.94 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.72, 0.78), crateMat);
    c1.position.set(-0.22, 0.36, -0.1);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.58, 0.64), agedWood);
    c2.position.set(0.46, 0.29, 0.18);
    c2.rotation.y = 0.28;
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.54), crateMat);
    c3.position.set(-0.18, 0.96, -0.06);
    c3.rotation.y = -0.22;
    g.add(c1, c2, c3);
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
  } else if (kind === 'floor_lamp') {
    g.add(getContactShadow(0.34));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.06, 10), brassMat);
    base.position.y = 0.03;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.62, 8), brassMat);
    pole.position.y = 0.84;
    pole.castShadow = true;
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, 0.32, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x7d6b50, emissive: 0x4a2c10, emissiveIntensity: 0.24, roughness: 0.96, side: THREE.DoubleSide })
    );
    shade.position.y = 1.64;
    shade.rotation.z = 0.08;
    g.add(base, pole, shade);
  } else if (kind === 'coat_rack') {
    g.add(getContactShadow(0.32));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.08, 8), darkWood);
    base.position.y = 0.04;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.048, 1.78, 8), darkWood);
    pole.position.y = 0.92;
    pole.castShadow = true;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.22), brassMat);
      hook.position.set(Math.sin(a) * 0.1, 1.68, Math.cos(a) * 0.1);
      hook.rotation.y = a;
      g.add(hook);
    }
    const coat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.22, 0.92, 8),
      new THREE.MeshStandardMaterial({ color: 0x221e1a, roughness: 0.96 })
    );
    coat.position.set(0.08, 1.16, 0.05);
    coat.rotation.z = -0.1;
    g.add(base, pole, coat);
  } else if (kind === 'wall_shelf') {
    // Wall-mounted dusty timber shelf with apothecary bottles & candle stub
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.055, 0.28), agedWood);
    plank.position.y = 1.48;
    for (const bx of [-0.42, 0.42]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.22), ironMat);
      bracket.position.set(bx, 1.38, -0.02);
      g.add(bracket);
    }
    const b1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x28362a, roughness: 0.3 })
    );
    b1.position.set(-0.28, 1.61, 0.02);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0x5d5244, roughness: 0.5 })
    );
    jar.position.set(0.06, 1.58, 0);
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.11, 6),
      new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.9 })
    );
    candle.position.set(0.32, 1.56, 0.03);
    g.add(plank, b1, jar, candle);
  } else if (kind === 'clutter_pile') {
    // Haunted attic/room clutter: broken timber plank, dusty trunk & spilled rags
    g.add(getContactShadow(0.65));
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.38, 0.46), darkWood);
    trunk.position.set(-0.1, 0.19, 0.06);
    trunk.rotation.y = 0.24;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.48), ironMat);
    strap.position.set(-0.26, 0.19, 0.06);
    strap.rotation.y = 0.24;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.045, 0.16), agedWood);
    plank.position.set(0.18, 0.14, -0.14);
    plank.rotation.set(0.06, -0.4, 0.22);
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.045, 8), agedWood);
    stoolTop.position.set(0.34, 0.22, 0.24);
    stoolTop.rotation.x = 1.25;
    g.add(trunk, strap, plank, stoolTop);
  } else if (kind === 'armchair') {
    // Plush wingback tufted horror armchair (0.92m × 0.88m × 1.12m)
    g.add(getContactShadow(0.66));
    for (const lx of [-0.34, 0.34]) {
      for (const lz of [-0.32, 0.3]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.032, 0.14, 8), darkWood);
        foot.position.set(lx, 0.07, lz);
        g.add(foot);
      }
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.82), leatherMat);
    base.position.y = 0.27;
    base.castShadow = true;
    base.receiveShadow = true;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.64), velvetMat);
    cushion.position.set(0, 0.45, 0.06);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 0.18), leatherMat);
    back.position.set(0, 0.72, -0.32);
    back.rotation.x = -0.12;
    back.castShadow = true;
    const backCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.84, 8), leatherMat);
    backCrest.rotation.z = Math.PI / 2;
    backCrest.position.set(0, 1.1, -0.35);
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.06), velvetMat);
    backPanel.position.set(0, 0.74, -0.23);
    backPanel.rotation.x = -0.12;
    for (const bx of [-0.14, 0.14]) {
      for (const by of [0.64, 0.82]) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), brassMat);
        tuft.position.set(bx, by, -0.195);
        g.add(tuft);
      }
    }
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.72), leatherMat);
      arm.position.set(side * 0.36, 0.54, 0.02);
      arm.castShadow = true;
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.74, 8), leatherMat);
      roll.rotation.x = Math.PI / 2;
      roll.position.set(side * 0.36, 0.7, 0.02);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.26), leatherMat);
      wing.position.set(side * 0.38, 0.9, -0.2);
      wing.rotation.y = side * -0.18;
      g.add(arm, roll, wing);
    }
    g.add(base, cushion, back, backCrest, backPanel);
  } else if (kind === 'vintage_fridge') {
    // Tall 1950s weathered enamel refrigerator (0.86m × 0.74m × 1.84m)
    g.add(getContactShadow(0.62));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.72, 0.7), enamelMat);
    body.position.y = 0.9;
    body.castShadow = true;
    body.receiveShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.66), enamelMat);
    crown.position.y = 1.79;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.022, 0.02), ironMat);
    seam.position.set(0, 1.28, 0.352);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.02), ironMat);
    grille.position.set(0, 0.18, 0.352);
    const hUpper = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.065), brassMat);
    hUpper.position.set(-0.31, 1.46, 0.38);
    const hLower = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.065), brassMat);
    hLower.position.set(-0.31, 0.94, 0.38);
    const rust = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.01), new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92 }));
    rust.position.set(0.22, 0.28, 0.354);
    g.add(body, crown, seam, grille, hUpper, hLower, rust);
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
  } else if (kind === 'cardboard_boxes') {
    // Stacked taped moving boxes with folded open top flaps
    g.add(getContactShadow(0.68));
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x9b8259, roughness: 0.68 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.48, 0.54), cardboardMat);
    b1.position.set(-0.14, 0.24, 0.04);
    b1.castShadow = true;
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.02, 0.06), tapeMat);
    t1.position.set(-0.14, 0.485, 0.04);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.42), cardboardMat);
    b2.position.set(-0.16, 0.66, 0.06);
    b2.rotation.y = 0.28;
    b2.castShadow = true;
    const flap1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.22), cardboardMat);
    flap1.position.set(-0.16, 0.86, 0.28);
    flap1.rotation.set(0.65, 0.28, 0);
    const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.38), cardboardMat);
    b3.position.set(0.36, 0.16, -0.14);
    b3.rotation.y = -0.36;
    b3.castShadow = true;
    g.add(b1, t1, b2, flap1, b3);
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
  } else if (kind === 'potted_plant') {
    // Tall ceramic urn with twisted gnarled dead indoor tree branches & drooping dusty fronds
    g.add(getContactShadow(0.42));
    const potPts = [
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.24, 0.24),
      new THREE.Vector2(0.22, 0.44),
      new THREE.Vector2(0.26, 0.52),
      new THREE.Vector2(0.21, 0.54),
    ];
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 12), ceramicMat);
    pot.castShadow = true;
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), darkWood);
    soil.position.y = 0.49;
    g.add(pot, soil);
    const branches = [
      [[0, 0.5, 0], [0.06, 0.92, 0.04], [-0.08, 1.36, -0.06], [0.04, 1.62, 0.02]],
      [[0, 0.5, 0], [-0.1, 0.85, 0.08], [-0.22, 1.24, 0.14]],
      [[0.02, 0.65, -0.02], [0.16, 1.02, -0.1], [0.24, 1.3, -0.16]],
    ];
    branches.forEach((pts) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.018, 5, false), agedWood);
      limb.castShadow = true;
      g.add(limb);
      const tip = pts[pts.length - 1];
      for (let lf = 0; lf < 4; lf++) {
        const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.07), deadPlantMat);
        const a = (lf / 4) * Math.PI * 2;
        frond.position.set(tip[0] + Math.cos(a) * 0.09, tip[1] - 0.04, tip[2] + Math.sin(a) * 0.09);
        frond.rotation.set(0.7, a, 0.3);
        g.add(frond);
      }
    });
  } else if (kind === 'coffee_table') {
    // Low carved parlor/bedroom table (1.16m × 0.64m × 0.46m) with books, bottle & dusty teacup
    g.add(getContactShadow(0.74));
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.64), darkWood);
    top.position.y = 0.44;
    top.castShadow = true;
    top.receiveShadow = true;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.035, 0.48), agedWood);
    shelf.position.y = 0.18;
    for (const lx of [-0.5, 0.5]) {
      for (const lz of [-0.25, 0.25]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.44, 6), darkWood);
        leg.position.set(lx, 0.22, lz);
        g.add(leg);
      }
    }
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.17), velvetMat);
    b1.position.set(-0.24, 0.495, 0.06);
    b1.rotation.y = 0.22;
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.04, 0.15), paperMat);
    b2.position.set(-0.22, 0.54, 0.05);
    b2.rotation.y = -0.15;
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.24, 8), glassGreenMat);
    bottle.position.set(0.28, 0.59, -0.06);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.075, 8), porcelainMat);
    cup.position.set(0.14, 0.508, 0.12);
    g.add(top, shelf, b1, b2, bottle, cup);
  } else if (kind === 'standing_mirror') {
    // Tall tilted Victorian cheval mirror (0.76m × 1.8m) with cracked silver glass
    g.add(getContactShadow(0.48));
    for (const sx of [-0.36, 0.36]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.54), darkWood);
      foot.position.set(sx, 0.035, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 1.56, 8), darkWood);
      post.position.set(sx, 0.82, 0);
      post.castShadow = true;
      g.add(foot, post);
    }
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(0, 0.98, 0);
    mirrorGroup.rotation.x = -0.08;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.44, 0.055), darkWood);
    frame.castShadow = true;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 1.3), mirrorGlassMat);
    glass.position.z = 0.03;
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.012, 0.008), ironMat);
    crack.position.set(0.04, 0.24, 0.034);
    crack.rotation.z = 0.62;
    mirrorGroup.add(frame, glass, crack);
    g.add(mirrorGroup);
  } else if (kind === 'wall_clock') {
    // Round vintage brass-rimmed wall clock
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 20), brassMat);
    rim.position.set(0, 2.02, 0.06);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 20), paperMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 2.02, 0.045);
    const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.012), ironMat);
    hHand.position.set(-0.03, 2.05, 0.072);
    hHand.rotation.z = 0.52;
    const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.012), ironMat);
    mHand.position.set(0.04, 2.06, 0.075);
    mHand.rotation.z = -0.68;
    g.add(rim, dial, hHand, mHand);
  } else if (kind === 'trash_can') {
    // Dented galvanized metal bin with tilted lid
    g.add(getContactShadow(0.3));
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.62, 12), steelDarkMat);
    bin.position.y = 0.31;
    bin.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.016, 6, 12), ironMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.62;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), steelDarkMat);
    lid.position.set(0.08, 0.64, 0.03);
    lid.rotation.z = -0.26;
    const paper = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07, 0), paperMat);
    paper.position.set(-0.06, 0.6, -0.02);
    g.add(bin, rim, lid, paper);
  } else if (kind === 'rack_shelf') {
    // Tall industrial steel cellar/pantry storage shelving (1.42m × 0.48m × 2.04m)
    g.add(getContactShadow(0.76));
    for (const px of [-0.66, 0.66]) {
      for (const pz of [-0.2, 0.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.04, 0.045), ironMat);
        post.position.set(px, 1.02, pz);
        post.castShadow = true;
        g.add(post);
      }
    }
    for (let s = 0; s < 4; s++) {
      const sy = 0.24 + s * 0.54;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.44), steelDarkMat);
      shelf.position.y = sy;
      shelf.castShadow = true;
      g.add(shelf);
      // Varied boxes, cans, and bottles stacked on each level
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.3), cardboardMat);
      box.position.set(-0.34 + (s % 2) * 0.65, sy + 0.15, 0);
      g.add(box);
      for (let c = 0; c < 3; c++) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.15, 8), c === 1 ? glassGreenMat : enamelMat);
        can.position.set(0.18 + c * 0.14 - (s % 2) * 0.68, sy + 0.095, c % 2 === 0 ? 0.06 : -0.05);
        g.add(can);
      }
    }
  } else if (kind === 'steamer_trunk') {
    // Heavy iron-bound vintage wooden steamer trunk (1.06m × 0.56m × 0.58m)
    g.add(getContactShadow(0.64));
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.46, 0.56), darkWood);
    body.position.y = 0.23;
    body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.58), agedWood);
    lid.position.y = 0.52;
    lid.castShadow = true;
    for (const sx of [-0.42, 0, 0.42]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.6, 0.6), ironMat);
      band.position.set(sx, 0.295, 0);
      g.add(band);
    }
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.04), brassMat);
    clasp.position.set(0, 0.44, 0.295);
    g.add(body, lid, clasp);
  }

  return g;
}

export function createFallingCansMesh(): THREE.Group {
  const g = new THREE.Group();
  const canMat = new THREE.MeshStandardMaterial({ color: 0x8f9499, metalness: 0.85, roughness: 0.32 });
  const labelMat = new THREE.MeshStandardMaterial({ color: 0x6f3932, roughness: 0.75 });
  const coords = [
    [-0.22, 0.14, 0],
    [0, 0.14, 0.06],
    [0.22, 0.14, -0.04],
    [-0.11, 0.36, 0.02],
    [0.12, 0.36, 0.02],
    [0, 0.58, 0.02],
  ];
  coords.forEach(([x, y, z], idx) => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 10), idx % 2 === 0 ? canMat : labelMat);
    can.position.set(x, y, z);
    can.userData.origPos = new THREE.Vector3(x, y, z);
    can.userData.scatterOffset = new THREE.Vector3((idx - 2.5) * 0.26, 0.09, (idx % 2 === 0 ? 1 : -1) * (0.28 + idx * 0.08));
    g.add(can);
  });
  return g;
}

export function createBearTrapMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(getContactShadow(0.42));

  const rustMat = new THREE.MeshStandardMaterial({ color: 0x3a2c24, metalness: 0.72, roughness: 0.62 });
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
  grad.addColorStop(0, '#c09a80');
  grad.addColorStop(0.55, '#ad836a');
  grad.addColorStop(1, '#8c644e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle grime & knuckle shading
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92,56,40,0.12)' : 'rgba(224,186,158,0.1)';
    ctx.beginPath();
    ctx.arc((i * 59) % 256, (i * 97) % 256, 8 + (i % 14), 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint tendon/vein lines
  ctx.strokeStyle = 'rgba(84,58,52,0.16)';
  ctx.lineWidth = 2;
  for (let v = 0; v < 4; v++) {
    ctx.beginPath();
    ctx.moveTo(40 + v * 52, 0);
    ctx.quadraticCurveTo(48 + v * 52, 128, 36 + v * 52, 256);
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
  curlAngle: number
): THREE.Group {
  const g = new THREE.Group();
  const seg1Len = len * 0.56;
  const seg2Len = len * 0.44;
  const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(rad, seg1Len * 0.72, 4, 8), skinMat);
  s1.position.set(0, 0, -seg1Len * 0.5);
  s1.rotation.x = Math.PI / 2;
  g.add(s1);

  const joint = new THREE.Group();
  joint.position.set(0, 0, -seg1Len);
  joint.rotation.x = curlAngle;
  const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.88, seg2Len * 0.68, 4, 8), skinMat);
  s2.position.set(0, 0, -seg2Len * 0.5);
  s2.rotation.x = Math.PI / 2;
  joint.add(s2);

  const nail = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.15, rad * 0.25, rad * 1.05), nailMat);
  nail.position.set(0, rad * 0.72, -seg2Len * 0.82);
  joint.add(nail);

  g.add(joint);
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
    color: 0xc29578,
    emissive: 0x3b281c,
    emissiveIntensity: 0.72,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xb89682,
    emissive: 0x2c2019,
    emissiveIntensity: 0.5,
    roughness: 0.5,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: knit.map,
    bumpMap: knit.bump,
    bumpScale: 0.022,
    color: 0x625d54,
    emissive: 0x1e1c18,
    emissiveIntensity: 0.65,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    map: knurl.map,
    bumpMap: knurl.bump,
    bumpScale: 0.024,
    color: 0x999284,
    emissive: 0x28241d,
    emissiveIntensity: 0.65,
    roughness: 0.38,
    metalness: 0.8,
    envMapIntensity: 0.75,
  });
  const headMetalMat = new THREE.MeshStandardMaterial({
    color: 0x8a8377,
    emissive: 0x231f19,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.86,
    envMapIntensity: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc2a162,
    emissive: 0x3a2d15,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.88,
  });
  const switchMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.58, metalness: 0.28 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xffdf99 });

  // Flashlight assembly pointing diagonally forward-right toward hallway center!
  const torch = new THREE.Group();
  torch.rotation.set(0.14, -0.44, -0.18);

  const profilePts = [
    new THREE.Vector2(0.0, -0.155),
    new THREE.Vector2(0.03, -0.15),
    new THREE.Vector2(0.032, -0.135),
    new THREE.Vector2(0.029, -0.125),
    new THREE.Vector2(0.03, 0.03),
    new THREE.Vector2(0.034, 0.045),
    new THREE.Vector2(0.046, 0.085),
    new THREE.Vector2(0.053, 0.122),
    new THREE.Vector2(0.055, 0.15),
    new THREE.Vector2(0.048, 0.155),
  ];
  const torchGeo = new THREE.LatheGeometry(profilePts, 24);
  torchGeo.rotateX(-Math.PI / 2); // Map +Y to -Z so lens faces forward!
  const torchMesh = new THREE.Mesh(torchGeo, steelMat);
  torch.add(torchMesh);

  // Flared head collar + brass accent rings matching reference steel flashlight
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.052, 22), headMetalMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.13;
  torch.add(bezel);

  for (const rz of [0.11, 0.123, -0.055]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rz < 0 ? 0.0335 : 0.0305, 0.0038, 8, 22), brassMat);
    ring.position.z = rz;
    torch.add(ring);
  }

  // Glowing warm-halogen lens disk
  const lensGlow = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), lensMat);
  lensGlow.position.z = -0.158;
  lensGlow.rotation.y = Math.PI;
  torch.add(lensGlow);

  // Top slide switch
  const switchBase = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.044), headMetalMat);
  switchBase.position.set(0, 0.033, -0.025);
  const switchBtn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.02), switchMat);
  switchBtn.position.set(0, 0.039, -0.032);
  torch.add(switchBase, switchBtn);

  root.add(torch);

  // Left Hand sculpted grip wrapping tightly around barrel
  const hand = new THREE.Group();
  hand.position.set(-0.014, -0.008, 0.025);
  hand.rotation.set(0.14, -0.44, -0.18);

  // Palm & wrist tucked smoothly along left/bottom of torch barrel
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.036, 0.082), skinMat);
  palm.position.set(-0.036, -0.012, 0.02);
  palm.rotation.z = 0.28;
  hand.add(palm);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.09, 12), skinMat);
  wrist.position.set(-0.072, -0.03, 0.076);
  wrist.rotation.set(Math.PI / 2 - 0.16, 0, -0.38);
  hand.add(wrist);

  // Ribbed dark charcoal knit sweater cuff & forearm running cleanly off bottom-left edge
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.11, 16), sleeveMat);
  cuff.position.set(-0.122, -0.058, 0.148);
  cuff.rotation.set(Math.PI / 2 - 0.18, 0, -0.44);
  hand.add(cuff);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.076, 0.34, 16), sleeveMat);
  forearm.position.set(-0.228, -0.11, 0.325);
  forearm.rotation.set(Math.PI / 2 - 0.2, 0, -0.48);
  hand.add(forearm);

  // Thumb resting snugly along top-left near switch button
  const thumb = createSculptedFinger(0.072, 0.013, skinMat, nailMat, -0.2);
  thumb.position.set(-0.016, 0.03, 0.002);
  thumb.rotation.set(0.14, -0.48, -0.22);
  hand.add(thumb);

  // Curled fingers gripping underside/right side of barrel
  const fSpecs = [
    [-0.004, -0.022, -0.046, 0.072, 0.0118],
    [0.014, -0.026, -0.024, 0.076, 0.0122],
    [0.017, -0.028, 0.0, 0.072, 0.0116],
    [0.015, -0.03, 0.022, 0.06, 0.0106],
  ];
  fSpecs.forEach(([fx, fy, fz, fl, fr]) => {
    const f = createSculptedFinger(fl, fr, skinMat, nailMat, 0.92);
    f.position.set(fx, fy, fz);
    f.rotation.set(0.62, 1.15, 0.24);
    hand.add(f);
  });

  root.add(hand);
  return { root, lensGlow };
}

export interface RightHeldRig {
  root: THREE.Group;
  itemMount: THREE.Group;
}

export function createRightHeldHandRig(): RightHeldRig {
  const root = new THREE.Group();
  root.userData.shared = true;

  const skinTex = getPlayerSkinTexture();
  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    color: 0x9b745c,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xc5a692, roughness: 0.42 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x262420,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.16,
  });
  const cuffTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b352d,
    roughness: 0.82,
    metalness: 0.1,
  });

  // Hand oriented slightly inward toward screen center pinching held item (e.g. brass key!)
  const hand = new THREE.Group();
  hand.rotation.set(0.08, 0.36, 0.12);

  // Palm
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.044, 0.084), skinMat);
  palm.position.set(0.02, -0.022, 0.028);
  palm.rotation.z = -0.32;
  hand.add(palm);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.095, 12), skinMat);
  wrist.position.set(0.056, -0.048, 0.092);
  wrist.rotation.set(Math.PI / 2 - 0.18, 0, 0.42);
  hand.add(wrist);

  // Worn dark jacket cuff + forearm trailing cleanly off bottom-right edge
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.085, 16), cuffTrimMat);
  cuff.position.set(0.105, -0.085, 0.17);
  cuff.rotation.set(Math.PI / 2 - 0.22, 0, 0.48);
  hand.add(cuff);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.076, 0.34, 16), jacketMat);
  forearm.position.set(0.215, -0.145, 0.35);
  forearm.rotation.set(Math.PI / 2 - 0.24, 0, 0.52);
  hand.add(forearm);

  // Thumb & index finger pinching the item handle cleanly!
  const thumb = createSculptedFinger(0.074, 0.014, skinMat, nailMat, 0.35);
  thumb.position.set(0.002, 0.018, 0.006);
  thumb.rotation.set(-0.24, 0.52, 0.3);
  hand.add(thumb);

  const idxFinger = createSculptedFinger(0.078, 0.0125, skinMat, nailMat, 0.92);
  idxFinger.position.set(0.032, 0.018, -0.025);
  idxFinger.rotation.set(0.32, 0.72, -0.2);
  hand.add(idxFinger);

  const midFinger = createSculptedFinger(0.078, 0.0122, skinMat, nailMat, 1.05);
  midFinger.position.set(0.044, -0.008, -0.01);
  midFinger.rotation.set(0.45, 0.78, -0.18);
  hand.add(midFinger);

  const ringFinger = createSculptedFinger(0.068, 0.0112, skinMat, nailMat, 1.08);
  ringFinger.position.set(0.046, -0.028, 0.012);
  ringFinger.rotation.set(0.55, 0.82, -0.15);
  hand.add(ringFinger);

  // Item mount right between thumb & index finger pinch point
  const itemMount = new THREE.Group();
  itemMount.position.set(-0.018, 0.024, -0.022);
  hand.add(itemMount);

  root.add(hand);
  return { root, itemMount };
}
