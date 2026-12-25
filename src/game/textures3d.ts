import * as THREE from 'three';

export interface TextureBundle {
  wallpaper: THREE.CanvasTexture;
  wallpaperBump: THREE.CanvasTexture;
  wallpaperNormal: THREE.CanvasTexture;
  wallpaperRoughness: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  plasterNormal: THREE.CanvasTexture;
  plasterRoughness: THREE.CanvasTexture;
  mahogany: THREE.CanvasTexture;
  mahoganyBump: THREE.CanvasTexture;
  mahoganyNormal: THREE.CanvasTexture;
  mahoganyRoughness: THREE.CanvasTexture;
  tileWall: THREE.CanvasTexture;
  tileBump: THREE.CanvasTexture;
  tileNormal: THREE.CanvasTexture;
  tileRoughness: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  atticWood: THREE.CanvasTexture;
  atticBump: THREE.CanvasTexture;
  atticNormal: THREE.CanvasTexture;
  atticRoughness: THREE.CanvasTexture;
  floralWall: THREE.CanvasTexture;
  floralBump: THREE.CanvasTexture;
  floralNormal: THREE.CanvasTexture;
  floralRoughness: THREE.CanvasTexture;
  bookshelf: THREE.CanvasTexture;
  bookshelfBump: THREE.CanvasTexture;
  bookshelfNormal: THREE.CanvasTexture;
  bookshelfRoughness: THREE.CanvasTexture;
  doorWood: THREE.CanvasTexture;
  doorWoodBump: THREE.CanvasTexture;
  doorNormal: THREE.CanvasTexture;
  doorRoughness: THREE.CanvasTexture;
  cellarDoorWood: THREE.CanvasTexture;
  frontDoorWood: THREE.CanvasTexture;
  floorWood: THREE.CanvasTexture;
  floorWoodBump: THREE.CanvasTexture;
  floorWoodRoughness: THREE.CanvasTexture;
  floorCarpet: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  floorStone: THREE.CanvasTexture;
  floorDirt: THREE.CanvasTexture;
  ceilingPlaster: THREE.CanvasTexture;
  ceilingNormal: THREE.CanvasTexture;
  grannyDress: THREE.CanvasTexture;
  grannyCardigan: THREE.CanvasTexture;
  grannyFace: THREE.CanvasTexture;
  lightShaft: THREE.CanvasTexture;
  lightPoolMoon: THREE.CanvasTexture;
  lightPoolWarm: THREE.CanvasTexture;
  sconceGlow: THREE.CanvasTexture;
  decalPaper: THREE.CanvasTexture;
  decalStain: THREE.CanvasTexture;
  dustMote: THREE.CanvasTexture;
  cobweb: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w = 256, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Strong baked Ambient Occlusion + aged dust grime gives ray-traced contact depth at 0 FPS cost!
function addBakedGrimeAndAO(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  alpha = 0.14
) {
  const r = seededRand(seed);
  // Subtle micro-mottle noise
  const count = Math.floor((w * h) / 420);
  for (let i = 0; i < count; i++) {
    const x = r() * w;
    const y = r() * h;
    const sz = 1 + r() * 4;
    ctx.fillStyle =
      r() > 0.45
        ? `rgba(7,8,7,${(r() * alpha).toFixed(3)})`
        : `rgba(170,164,146,${(r() * alpha * 0.32).toFixed(3)})`;
    ctx.fillRect(x, y, sz, sz);
  }
  // Vertical edge AO (subtle pillar corner darkening for room depth)
  const leftG = ctx.createLinearGradient(0, 0, w * 0.14, 0);
  leftG.addColorStop(0, 'rgba(10,11,10,0.22)');
  leftG.addColorStop(1, 'rgba(10,11,10,0)');
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, w * 0.14, h);
  const rightG = ctx.createLinearGradient(w, 0, w * 0.86, 0);
  rightG.addColorStop(0, 'rgba(10,11,10,0.22)');
  rightG.addColorStop(1, 'rgba(10,11,10,0)');
  ctx.fillStyle = rightG;
  ctx.fillRect(w * 0.86, 0, w * 0.14, h);

  // Soft baked ceiling cornice AO (rich contact depth without crushing to pure black)
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.3);
  topGrad.addColorStop(0, 'rgba(10,10,11,0.42)');
  topGrad.addColorStop(0.5, 'rgba(10,10,11,0.14)');
  topGrad.addColorStop(1, 'rgba(10,10,11,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.3);

  // Soft baked floor baseboard AO
  const botGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  botGrad.addColorStop(0, 'rgba(10,10,11,0)');
  botGrad.addColorStop(0.65, 'rgba(10,10,11,0.18)');
  botGrad.addColorStop(1, 'rgba(10,10,11,0.44)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
}

function drawWainscoting(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D | null,
  w: number,
  h: number,
  seed: number
) {
  const r = seededRand(seed);
  const topY = Math.floor(h * 0.75);
  // Desaturated dark rotted walnut baseboard
  ctx.fillStyle = '#29221c';
  ctx.fillRect(0, topY, w, h - topY);
  // Chair rail molding w/ top catchlight & under-shadow
  ctx.fillStyle = '#3d332a';
  ctx.fillRect(0, topY - 5, w, 6);
  ctx.fillStyle = '#110d0a';
  ctx.fillRect(0, topY + 1, w, 3);
  if (bumpCtx) {
    bumpCtx.fillStyle = '#d4d4d4';
    bumpCtx.fillRect(0, topY - 5, w, 6);
    bumpCtx.fillStyle = '#8d8d8d';
    bumpCtx.fillRect(0, topY, w, h - topY);
  }
  const pw = w / 4;
  for (let i = 0; i < 4; i++) {
    const px = i * pw + 6;
    const py = topY + 9;
    const width = pw - 12;
    const height = h - topY - 17;
    ctx.fillStyle = '#1e1914';
    ctx.fillRect(px, py, width, height);
    ctx.strokeStyle = '#0e0b09';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, width, height);
    ctx.strokeStyle = '#473a2f';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 3, py + 3, width - 6, height - 6);
    if (bumpCtx) {
      bumpCtx.strokeStyle = '#2c2c2c';
      bumpCtx.lineWidth = 3;
      bumpCtx.strokeRect(px, py, width, height);
    }
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = `rgba(92,80,66,${(0.1 + r() * 0.16).toFixed(2)})`;
      ctx.fillRect(px + r() * width * 0.7, py + r() * height * 0.7, 6 + r() * 14, 1 + r() * 3);
    }
  }
  ctx.fillStyle = '#100d0a';
  ctx.fillRect(0, h - 8, w, 8);
}

function drawDamaskMotif(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.52, -s * 0.35, s * 0.34, 0);
  ctx.quadraticCurveTo(s * 0.52, s * 0.35, 0, s);
  ctx.quadraticCurveTo(-s * 0.52, s * 0.35, -s * 0.34, 0);
  ctx.quadraticCurveTo(-s * 0.52, -s * 0.35, 0, -s);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * s * 0.54, -s * 0.18, s * 0.19, 0, Math.PI * 2);
    ctx.arc(side * s * 0.54, s * 0.2, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function canvasToNormalAndRoughness(
  bumpCanvas: HTMLCanvasElement,
  strength = 3.2,
  roughMin = 0.56,
  roughMax = 0.94
): { normalCanvas: HTMLCanvasElement; roughCanvas: HTMLCanvasElement } {
  const w = bumpCanvas.width;
  const h = bumpCanvas.height;
  const bCtx = bumpCanvas.getContext('2d')!;
  const src = bCtx.getImageData(0, 0, w, h).data;

  const [nC, nCtx] = makeCanvas(w, h);
  const nImg = nCtx.createImageData(w, h);
  const nd = nImg.data;

  const [rC, rCtx] = makeCanvas(w, h);
  const rImg = rCtx.createImageData(w, h);
  const rd = rImg.data;

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const hVal = src[idx] / 255;

      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      nd[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      // Recessed crevices are rougher/grimy; raised surfaces hold slight polish
      const rough = roughMin + (1 - hVal) * (roughMax - roughMin);
      const rByte = Math.max(0, Math.min(255, Math.round(rough * 255)));
      rd[idx] = rByte;
      rd[idx + 1] = rByte;
      rd[idx + 2] = rByte;
      rd[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { normalCanvas: nC, roughCanvas: rC };
}

export function buildTextureBundle(maxAnisotropy = 2): TextureBundle {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const created: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. ULTRA-CRISP 4K-FEEL DECAYING VICTORIAN PEELING DAMASK WALLPAPER OVER EXPOSED LATH (1024x1024)
  const [wpC, wp] = makeCanvas(1024, 1024);
  const [wpBC, wpB] = makeCanvas(1024, 1024);
  wp.fillStyle = '#6f6a5b';
  wp.fillRect(0, 0, 1024, 1024);
  wpB.fillStyle = '#9e9e9e';
  wpB.fillRect(0, 0, 1024, 1024);
  // Subtle vertical paper-weave sheen & seam relief lines
  for (let x = 0; x < 1024; x += 128) {
    wp.fillStyle = '#5e594b';
    wp.fillRect(x, 0, 64, 776);
    wp.fillStyle = 'rgba(18,16,12,0.34)';
    wp.fillRect(x, 0, 3, 776);
    wp.fillStyle = 'rgba(182,172,150,0.16)';
    wp.fillRect(x + 3, 0, 2, 776);
    wpB.fillStyle = '#7c7c7c';
    wpB.fillRect(x, 0, 3, 776);
  }
  // Fine horizontal linen paper grain fibers
  const rWpFiber = seededRand(119);
  for (let y = 0; y < 776; y += 3) {
    wp.fillStyle = y % 6 === 0 ? 'rgba(20,18,14,0.06)' : 'rgba(190,182,162,0.04)';
    wp.fillRect(0, y, 1024, 1);
  }
  for (let i = 0; i < 600; i++) {
    wp.fillStyle = rWpFiber() > 0.5 ? 'rgba(24,20,15,0.09)' : 'rgba(192,182,160,0.07)';
    wp.fillRect(rWpFiber() * 1024, rWpFiber() * 776, 1 + rWpFiber() * 2, 8 + rWpFiber() * 22);
  }
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 128 + 64;
      const cy = row * 164 + (col % 2 === 0 ? 48 : 128);
      drawDamaskMotif(wp, cx, cy, 40, 'rgba(164,152,128,0.38)');
      drawDamaskMotif(wp, cx, cy, 20, 'rgba(58,52,40,0.46)');
      drawDamaskMotif(wpB, cx, cy, 36, 'rgba(222,222,222,0.38)');
    }
  }
  // Damp plaster peels & aged water seepage halos
  const rWp = seededRand(121);
  for (let i = 0; i < 16; i++) {
    const cx = rWp() * 1024;
    const cy = 56 + rWp() * 660;
    const rad = 76 + rWp() * 160;
    const g = wp.createRadialGradient(cx, cy, 10, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(128,116,96,0.46)' : 'rgba(22,18,13,0.42)');
    g.addColorStop(1, 'rgba(78,72,62,0)');
    wp.fillStyle = g;
    wp.beginPath();
    wp.arc(cx, cy, rad, 0, Math.PI * 2);
    wp.fill();
  }
  // Jagged torn wallpaper cavities revealing rough mortar & wooden lath slats
  const drawExposedLathPatch = (px: number, py: number, pw: number, ph: number, seed: number) => {
    const rl = seededRand(seed);
    const pts: Array<[number, number]> = [];
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const rx = (0.66 + rl() * 0.42) * pw;
      const ry = (0.66 + rl() * 0.44) * ph;
      pts.push([px + Math.cos(ang) * rx, py + Math.sin(ang) * ry]);
    }
    const trace = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    wp.save();
    wp.translate(6, 8);
    trace(wp);
    wp.fillStyle = 'rgba(12,10,7,0.62)';
    wp.fill();
    wp.restore();

    wp.save();
    trace(wp);
    wp.clip();
    wp.fillStyle = '#363028';
    wp.fillRect(px - pw * 1.4, py - ph * 1.4, pw * 2.8, ph * 2.8);
    wpB.save();
    trace(wpB);
    wpB.clip();
    wpB.fillStyle = '#1e1e1e';
    wpB.fillRect(px - pw * 1.4, py - ph * 1.4, pw * 2.8, ph * 2.8);

    const yStart = py - ph * 1.25;
    const yEnd = py + ph * 1.25;
    for (let ly = yStart; ly < yEnd; ly += 28) {
      wp.fillStyle = '#140f0b';
      wp.fillRect(px - pw * 1.4, ly, pw * 2.8, 9);
      wp.fillStyle = rl() > 0.4 ? '#4d3b29' : '#3b2c1e';
      wp.fillRect(px - pw * 1.4, ly + 9, pw * 2.8, 17);
      wp.fillStyle = 'rgba(148,120,88,0.24)';
      wp.fillRect(px - pw * 1.4, ly + 9, pw * 2.8, 3);
      wpB.fillStyle = '#686868';
      wpB.fillRect(px - pw * 1.4, ly + 9, pw * 2.8, 17);
    }
    wp.restore();
    wpB.restore();

    wp.save();
    trace(wp);
    wp.strokeStyle = 'rgba(204,192,166,0.66)';
    wp.lineWidth = 4;
    wp.stroke();
    wp.restore();
  };
  drawExposedLathPatch(236, 356, 82, 120, 501);
  drawExposedLathPatch(792, 530, 74, 92, 502);
  drawExposedLathPatch(544, 236, 58, 76, 503);

  for (let c = 0; c < 6; c++) {
    let px = rWp() * 1024;
    let py = 30 + rWp() * 340;
    wp.strokeStyle = 'rgba(20,18,14,0.34)';
    wp.lineWidth = 1.4;
    wpB.strokeStyle = '#484848';
    wpB.lineWidth = 2.2;
    wp.beginPath();
    wpB.beginPath();
    wp.moveTo(px, py);
    wpB.moveTo(px, py);
    for (let s = 0; s < 14; s++) {
      px += (rWp() - 0.5) * 26;
      py += 16 + rWp() * 24;
      wp.lineTo(px, py);
      wpB.lineTo(px, py);
    }
    wp.stroke();
    wpB.stroke();
  }
  drawWainscoting(wp, wpB, 1024, 1024, 130);
  addBakedGrimeAndAO(wp, 1024, 1024, 101, 0.16);

  // 2. ULTRA-CRISP 4K-FEEL AGED VENETIAN PLASTER WALL (1024x1024 fine trowel grain & hairline fissures)
  const [plC, pl] = makeCanvas(1024, 1024);
  const [plBC, plB] = makeCanvas(1024, 1024);
  pl.fillStyle = '#5a564d';
  pl.fillRect(0, 0, 1024, 1024);
  plB.fillStyle = '#929292';
  plB.fillRect(0, 0, 1024, 1024);
  const rPl = seededRand(144);
  // Subtle limewash trowel mottling & damp mineral clouds (soft radial washes, zero blocky pixels!)
  for (let i = 0; i < 42; i++) {
    const x = rPl() * 1024;
    const y = rPl() * 760;
    const rad = 52 + rPl() * 150;
    const g = pl.createRadialGradient(x, y, 8, x, y, rad);
    g.addColorStop(0, rPl() > 0.5 ? 'rgba(42,38,32,0.34)' : 'rgba(132,126,114,0.22)');
    g.addColorStop(1, 'rgba(90,86,77,0)');
    pl.fillStyle = g;
    pl.beginPath();
    pl.arc(x, y, rad, 0, Math.PI * 2);
    pl.fill();

    const bg = plB.createRadialGradient(x, y, 6, x, y, rad * 0.75);
    bg.addColorStop(0, rPl() > 0.5 ? 'rgba(116,116,116,0.28)' : 'rgba(176,176,176,0.22)');
    bg.addColorStop(1, 'rgba(146,146,146,0)');
    plB.fillStyle = bg;
    plB.beginPath();
    plB.arc(x, y, rad * 0.75, 0, Math.PI * 2);
    plB.fill();
  }
  // Fine micro-stucco mineral stipple (1-1.5px sub-grain)
  for (let i = 0; i < 2200; i++) {
    const gx = rPl() * 1024;
    const gy = rPl() * 776;
    pl.fillStyle = rPl() > 0.5 ? 'rgba(28,25,21,0.13)' : 'rgba(154,148,134,0.09)';
    pl.fillRect(gx, gy, 1.4, 1.4);
    plB.fillStyle = rPl() > 0.5 ? '#848484' : '#a4a4a4';
    plB.fillRect(gx, gy, 1.5, 1.5);
  }
  // Organic branching hairline plaster cracks
  for (let c = 0; c < 7; c++) {
    let cx = rPl() * 1024;
    let cy = 36 + rPl() * 440;
    pl.strokeStyle = 'rgba(22,19,15,0.44)';
    pl.lineWidth = 1.2 + rPl() * 0.9;
    plB.strokeStyle = '#363636';
    plB.lineWidth = 2.4;
    pl.beginPath();
    plB.beginPath();
    pl.moveTo(cx, cy);
    plB.moveTo(cx, cy);
    let ang = Math.PI * 0.5 + (rPl() - 0.5) * 0.7;
    for (let s = 0; s < 16; s++) {
      ang += (rPl() - 0.5) * 0.55;
      const step = 12 + rPl() * 18;
      cx += Math.cos(ang) * step;
      cy += Math.sin(ang) * step;
      pl.lineTo(cx, cy);
      plB.lineTo(cx, cy);
    }
    pl.stroke();
    plB.stroke();
  }
  drawWainscoting(pl, plB, 1024, 1024, 146);
  addBakedGrimeAndAO(pl, 1024, 1024, 147, 0.16);

  // 3. Dark Desaturated Walnut Paneling (512px crisp relief!)
  const [mhC, mh] = makeCanvas(512, 512);
  const [mhBC, mhB] = makeCanvas(512, 512);
  mh.fillStyle = '#2d251e';
  mh.fillRect(0, 0, 512, 512);
  mhB.fillStyle = '#707070';
  mhB.fillRect(0, 0, 512, 512);
  const rMh = seededRand(202);
  for (let i = 0; i < 240; i++) {
    mh.fillStyle = rMh() > 0.5 ? 'rgba(12,9,7,0.28)' : 'rgba(78,63,48,0.18)';
    mh.fillRect(rMh() * 512, 0, 1 + rMh() * 3, 512);
  }
  for (let x = 18; x < 512; x += 128) {
    mh.strokeStyle = '#120d09';
    mh.lineWidth = 10;
    mh.strokeRect(x, 36, 92, 304);
    mh.strokeStyle = '#4e3f31';
    mh.lineWidth = 3;
    mh.strokeRect(x + 8, 44, 76, 288);
    mh.strokeStyle = '#120d09';
    mh.lineWidth = 8;
    mh.strokeRect(x, 376, 92, 108);
    mhB.strokeStyle = '#d4d4d4';
    mhB.lineWidth = 8;
    mhB.strokeRect(x + 8, 44, 76, 288);
  }
  addBakedGrimeAndAO(mh, 512, 512, 203, 0.14);

  // 4. Grimy Cracked Tile Wall (Kitchen/Bathroom)
  const [tlC, tl] = makeCanvas(256, 256);
  const [tlBC, tlB] = makeCanvas(256, 256);
  tl.fillStyle = '#4d524c';
  tl.fillRect(0, 0, 256, 256);
  tlB.fillStyle = '#b4b4b4';
  tlB.fillRect(0, 0, 256, 256);
  const rTl = seededRand(303);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = Math.floor(rTl() * 16) - 8;
      tl.fillStyle = `rgb(${76 + shade},${82 + shade},${76 + shade})`;
      tl.fillRect(x + 2, y + 2, 28, 28);
      tlB.fillStyle = '#3d3d3d';
      tlB.fillRect(x, y, 32, 2);
      tlB.fillRect(x, y, 2, 32);
    }
  }
  addBakedGrimeAndAO(tl, 256, 256, 304, 0.18);

  // 5. Damp Cellar Stone Wall (crisp 512x512 ashlar stone & wet mortar)
  const [stC, st] = makeCanvas(512, 512);
  const [stBC, stB] = makeCanvas(512, 512);
  st.fillStyle = '#1b1d1f';
  st.fillRect(0, 0, 512, 512);
  stB.fillStyle = '#262626';
  stB.fillRect(0, 0, 512, 512);
  const rSt = seededRand(404);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 64;
    const y = row * 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + off;
      const v = 42 + Math.floor(rSt() * 24);
      st.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      st.fillRect(x + 4, y + 4, 120, 56);
      st.fillStyle = 'rgba(130,136,138,0.12)';
      st.fillRect(x + 4, y + 4, 120, 4);
      st.fillStyle = 'rgba(8,10,12,0.34)';
      st.fillRect(x + 4, y + 54, 120, 6);
      stB.fillStyle = `rgb(${150 + Math.floor(rSt() * 52)},162,162)`;
      stB.fillRect(x + 5, y + 5, 118, 54);
    }
  }
  for (let i = 0; i < 600; i++) {
    st.fillStyle = rSt() > 0.5 ? 'rgba(12,14,15,0.22)' : 'rgba(110,115,110,0.1)';
    st.fillRect(rSt() * 512, rSt() * 512, 2, 2);
  }
  addBakedGrimeAndAO(st, 512, 512, 405, 0.2);

  // 6. Attic Aged Timber Wall (crisp 512x512 weathered plank grain)
  const [atC, at] = makeCanvas(512, 512);
  const [atBC, atB] = makeCanvas(512, 512);
  at.fillStyle = '#302922';
  at.fillRect(0, 0, 512, 512);
  atB.fillStyle = '#888888';
  atB.fillRect(0, 0, 512, 512);
  const rAt = seededRand(505);
  for (let y = 0; y < 512; y += 64) {
    const v = Math.floor(rAt() * 14) - 7;
    at.fillStyle = `rgb(${54 + v},${46 + v},${36 + v})`;
    at.fillRect(0, y + 2, 512, 60);
    for (let g = 0; g < 18; g++) {
      at.fillStyle = g % 2 === 0 ? 'rgba(16,12,8,0.22)' : 'rgba(110,92,70,0.09)';
      at.fillRect(0, y + 4 + rAt() * 54, 512, 1.5);
    }
    at.fillStyle = '#120f0b';
    at.fillRect(0, y, 512, 3);
    atB.fillStyle = '#242424';
    atB.fillRect(0, y, 512, 3);
  }
  addBakedGrimeAndAO(at, 512, 512, 506, 0.16);

  // 7. ULTRA-CRISP 4K-FEEL MASTER BEDROOM PEELING OLIVE-GREY BOTANICAL WALLPAPER (1024x1024 + Bump)
  const [flC, fl] = makeCanvas(1024, 1024);
  const [flBC, flB] = makeCanvas(1024, 1024);
  fl.fillStyle = '#45483f';
  fl.fillRect(0, 0, 1024, 1024);
  flB.fillStyle = '#929292';
  flB.fillRect(0, 0, 1024, 1024);
  for (let x = 0; x < 1024; x += 128) {
    fl.fillStyle = 'rgba(50,54,46,0.48)';
    fl.fillRect(x, 0, 62, 776);
    fl.fillStyle = 'rgba(18,20,16,0.28)';
    fl.fillRect(x, 0, 3, 776);
    flB.fillStyle = '#787878';
    flB.fillRect(x, 0, 3, 776);
  }
  const rFl = seededRand(604);
  // Fine horizontal fabric threads
  for (let y = 0; y < 776; y += 4) {
    fl.fillStyle = y % 8 === 0 ? 'rgba(16,18,14,0.08)' : 'rgba(176,178,158,0.05)';
    fl.fillRect(0, y, 1024, 1);
  }
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 128 + 64;
      const cy = row * 164 + (col % 2 === 0 ? 44 : 124);
      drawDamaskMotif(fl, cx, cy, 34, 'rgba(116,116,100,0.32)');
      drawDamaskMotif(fl, cx, cy, 18, 'rgba(40,44,36,0.46)');
      drawDamaskMotif(flB, cx, cy, 30, 'rgba(210,210,210,0.34)');
    }
  }
  for (let i = 0; i < 10; i++) {
    const cx = rFl() * 1024;
    const cy = 72 + rFl() * 620;
    const rad = 76 + rFl() * 140;
    const g = fl.createRadialGradient(cx, cy, 10, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(104,98,84,0.34)' : 'rgba(22,24,20,0.34)');
    g.addColorStop(1, 'rgba(67,70,62,0)');
    fl.fillStyle = g;
    fl.beginPath();
    fl.arc(cx, cy, rad, 0, Math.PI * 2);
    fl.fill();
  }
  for (let c = 0; c < 6; c++) {
    let px = rFl() * 1024;
    let py = 40 + rFl() * 320;
    fl.strokeStyle = 'rgba(16,15,12,0.34)';
    fl.lineWidth = 1.4;
    flB.strokeStyle = '#3c3c3c';
    flB.lineWidth = 2.4;
    fl.beginPath();
    flB.beginPath();
    fl.moveTo(px, py);
    flB.moveTo(px, py);
    let ang = Math.PI * 0.5 + (rFl() - 0.5) * 0.65;
    for (let s = 0; s < 14; s++) {
      ang += (rFl() - 0.5) * 0.5;
      const step = 12 + rFl() * 16;
      px += Math.cos(ang) * step;
      py += Math.sin(ang) * step;
      fl.lineTo(px, py);
      flB.lineTo(px, py);
    }
    fl.stroke();
    flB.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const wx = 128 + rFl() * 768;
    const wy = 96 + rFl() * 520;
    const wr = 68 + rFl() * 98;
    const wg = fl.createRadialGradient(wx, wy, 6, wx, wy, wr);
    wg.addColorStop(0, 'rgba(34,29,23,0.42)');
    wg.addColorStop(0.65, 'rgba(52,46,36,0.22)');
    wg.addColorStop(1, 'rgba(67,70,62,0)');
    fl.fillStyle = wg;
    fl.beginPath();
    fl.arc(wx, wy, wr, 0, Math.PI * 2);
    fl.fill();
  }
  drawWainscoting(fl, flB, 1024, 1024, 605);
  addBakedGrimeAndAO(fl, 1024, 1024, 606, 0.17);

  // 8. ULTRA-CRISP 4K-FEEL CARVED STUDY BOOKSHELF WALL (1024x1024 + Crisp Bump Map)
  const [bkC, bk] = makeCanvas(1024, 1024);
  const [bkBC, bkB] = makeCanvas(1024, 1024);
  // Deep dark oak backboard inside shelf recesses
  bk.fillStyle = '#140f0b';
  bk.fillRect(0, 0, 1024, 1024);
  bkB.fillStyle = '#181818';
  bkB.fillRect(0, 0, 1024, 1024);

  const rBk = seededRand(707);
  // Subtle wood planks on rear backing board
  for (let x = 0; x < 1024; x += 64) {
    bk.fillStyle = x % 128 === 0 ? 'rgba(36,26,18,0.45)' : 'rgba(18,13,9,0.55)';
    bk.fillRect(x + 2, 0, 60, 1024);
    bk.fillStyle = '#090604';
    bk.fillRect(x, 0, 2, 1024);
  }

  const bookPalette: Array<[string, string, string]> = [
    ['#5d2424', '#331212', '#c2a460'],
    ['#233747', '#13202b', '#baa068'],
    ['#314229', '#1b2616', '#b89f64'],
    ['#5c4829', '#332614', '#d2b878'],
    ['#3c2d45', '#211827', '#b29964'],
    ['#473324', '#261a11', '#c7aa6c'],
    ['#2a2d33', '#16181c', '#a99a74'],
    ['#633422', '#381c11', '#ccb074'],
  ];

  // Outer carved mahogany bookcase side stiles (left & right pillars)
  const drawShelfFrameStile = (sx: number, sw: number) => {
    const sg = bk.createLinearGradient(sx, 0, sx + sw, 0);
    sg.addColorStop(0, '#221710');
    sg.addColorStop(0.35, '#463122');
    sg.addColorStop(0.75, '#352418');
    sg.addColorStop(1, '#1a110b');
    bk.fillStyle = sg;
    bk.fillRect(sx, 0, sw, 1024);
    bkB.fillStyle = '#d6d6d6';
    bkB.fillRect(sx, 0, sw, 1024);
    bk.strokeStyle = '#120b07';
    bk.lineWidth = 3;
    bk.strokeRect(sx + 4, 8, sw - 8, 1008);
  };

  // 5 deep Victorian shelves with recessed alcove shadow & detailed leather-bound books
  for (let row = 0; row < 5; row++) {
    const bayTop = 28 + row * 196;
    const shelfTop = bayTop + 158;

    // Top cove shadow inside each bay under upper shelf
    const topShad = bk.createLinearGradient(0, bayTop, 0, bayTop + 56);
    topShad.addColorStop(0, 'rgba(6,4,3,0.92)');
    topShad.addColorStop(1, 'rgba(6,4,3,0)');
    bk.fillStyle = topShad;
    bk.fillRect(28, bayTop, 968, 56);

    // Draw upright leather-bound tomes, tilted stacks & aged paper sheaves
    let bx = 36;
    while (bx < 974) {
      if (rBk() < 0.09) {
        // Horizontal stacked books or empty dusty gap
        if (rBk() < 0.55 && bx < 900) {
          const sw = 58 + Math.floor(rBk() * 26);
          for (let st = 0; st < 2; st++) {
            const [cMain, cDark, cGold] = bookPalette[Math.floor(rBk() * bookPalette.length)];
            const sh = 18 + Math.floor(rBk() * 8);
            const sy = shelfTop - (st + 1) * (sh + 2);
            bk.fillStyle = cMain;
            bk.fillRect(bx + 2, sy, sw, sh);
            bk.fillStyle = '#9c8c72';
            bk.fillRect(bx + 6, sy + 4, sw - 12, sh - 8);
            bk.fillStyle = cDark;
            bk.fillRect(bx + 2, sy + sh - 3, sw, 3);
            bkB.fillStyle = '#a8a8a8';
            bkB.fillRect(bx + 2, sy, sw, sh);
          }
          // Stacked parchment note peeking out
          bk.fillStyle = '#b4a58a';
          bk.fillRect(bx + 10, shelfTop - 48, 34, 6);
          bx += sw + 10;
        } else {
          bx += 26 + Math.floor(rBk() * 32);
        }
        continue;
      }

      const bw = 20 + Math.floor(rBk() * 22);
      const bh = 96 + Math.floor(rBk() * 48);
      const [cMain, cDark, cGold] = bookPalette[Math.floor(rBk() * bookPalette.length)];
      const by = shelfTop - bh;

      // Cast right drop shadow onto backboard/neighbor
      bk.fillStyle = 'rgba(5,4,3,0.68)';
      bk.fillRect(bx + bw - 2, by + 6, 7, bh - 6);

      // Cylindrical spine shading
      const spGrad = bk.createLinearGradient(bx, by, bx + bw, by);
      spGrad.addColorStop(0, cDark);
      spGrad.addColorStop(0.28, cMain);
      spGrad.addColorStop(0.65, cMain);
      spGrad.addColorStop(1, cDark);
      bk.fillStyle = spGrad;
      bk.fillRect(bx, by, bw - 2, bh);

      // Spine bump relief
      const bGrad = bkB.createLinearGradient(bx, by, bx + bw, by);
      bGrad.addColorStop(0, '#5a5a5a');
      bGrad.addColorStop(0.5, '#c6c6c6');
      bGrad.addColorStop(1, '#525252');
      bkB.fillStyle = bGrad;
      bkB.fillRect(bx, by, bw - 2, bh);

      // Gold/aged gilt spine bands & label plates
      bk.fillStyle = cGold;
      bk.globalAlpha = 0.62;
      bk.fillRect(bx + 2, by + 12, bw - 6, 3);
      bk.fillRect(bx + 2, by + 20, bw - 6, 2);
      bk.fillRect(bx + 2, shelfTop - 16, bw - 6, 3);
      if (bw >= 24 && rBk() > 0.35) {
        bk.fillStyle = 'rgba(20,16,12,0.52)';
        bk.fillRect(bx + 3, by + 28, bw - 8, 22);
        bk.strokeStyle = cGold;
        bk.lineWidth = 1.4;
        bk.strokeRect(bx + 3, by + 28, bw - 8, 22);
      }
      bk.globalAlpha = 1;

      // Raised leather spine cords in bump map
      bkB.fillStyle = '#ebebeb';
      bkB.fillRect(bx + 1, by + 11, bw - 4, 4);
      bkB.fillRect(bx + 1, shelfTop - 17, bw - 4, 4);

      bx += bw + (rBk() > 0.85 ? 4 : 1);
    }

    // Thick beveled walnut shelf plank + highlight lip + under-shadow
    const shelfG = bk.createLinearGradient(0, shelfTop, 0, shelfTop + 26);
    shelfG.addColorStop(0, '#5b432f');
    shelfG.addColorStop(0.28, '#412e20');
    shelfG.addColorStop(0.85, '#291c13');
    shelfG.addColorStop(1, '#120b07');
    bk.fillStyle = shelfG;
    bk.fillRect(0, shelfTop, 1024, 26);
    bk.fillStyle = 'rgba(182,146,104,0.28)';
    bk.fillRect(28, shelfTop, 968, 3);
    bk.fillStyle = 'rgba(5,4,3,0.75)';
    bk.fillRect(28, shelfTop + 26, 968, 12);

    bkB.fillStyle = '#e0e0e0';
    bkB.fillRect(0, shelfTop, 1024, 24);
    bkB.fillStyle = '#282828';
    bkB.fillRect(0, shelfTop + 24, 1024, 6);
  }
  drawShelfFrameStile(0, 32);
  drawShelfFrameStile(992, 32);
  addBakedGrimeAndAO(bk, 1024, 1024, 708, 0.16);

  // 9. DOOR 01: Pale Weathered 4-Panel Victorian Parlor Door (Hero 512px — exact match to reference screenshot!)
  const [drC, dr] = makeCanvas(512, 512);
  const [drBC, drB] = makeCanvas(512, 512);
  dr.fillStyle = '#928c80';
  dr.fillRect(0, 0, 512, 512);
  drB.fillStyle = '#8e8e8e';
  drB.fillRect(0, 0, 512, 512);
  const rDr = seededRand(808);
  for (let i = 0; i < 200; i++) {
    dr.fillStyle = rDr() > 0.42 ? 'rgba(66,54,42,0.22)' : 'rgba(186,178,166,0.24)';
    dr.fillRect(rDr() * 512, rDr() * 512, 2 + rDr() * 10, 14 + rDr() * 64);
  }
  const drawPanel = (x: number, y: number, w: number, h: number) => {
    dr.fillStyle = '#756f64';
    dr.fillRect(x, y, w, h);
    dr.strokeStyle = '#332d25';
    dr.lineWidth = 10;
    dr.strokeRect(x, y, w, h);
    dr.strokeStyle = '#b4ada0';
    dr.lineWidth = 4;
    dr.strokeRect(x + 12, y + 12, w - 24, h - 24);
    drB.fillStyle = '#444444';
    drB.fillRect(x, y, w, h);
    drB.strokeStyle = '#c8c8c8';
    drB.lineWidth = 10;
    drB.strokeRect(x + 12, y + 12, w - 24, h - 24);
  };
  drawPanel(48, 36, 186, 198);
  drawPanel(278, 36, 186, 198);
  drawPanel(48, 272, 186, 204);
  drawPanel(278, 272, 186, 204);
  dr.fillStyle = '#8b7245';
  dr.fillRect(434, 240, 26, 78);
  addBakedGrimeAndAO(dr, 512, 512, 811, 0.12);

  // 10. DOOR 02: Reinforced Plank Cellar Door (iron straps & rivets)
  const [cdC, cd] = makeCanvas(256, 256);
  cd.fillStyle = '#332820';
  cd.fillRect(0, 0, 256, 256);
  const rCd = seededRand(812);
  for (let x = 0; x < 256; x += 32) {
    const shade = Math.floor(rCd() * 14) - 7;
    cd.fillStyle = `rgb(${54 + shade},${42 + shade},${32 + shade})`;
    cd.fillRect(x + 1, 0, 30, 256);
    cd.fillStyle = '#120d09';
    cd.fillRect(x, 0, 2, 256);
  }
  for (const by of [38, 116, 196]) {
    cd.fillStyle = '#222427';
    cd.fillRect(0, by, 256, 18);
    for (let rx = 14; rx < 250; rx += 38) {
      cd.fillStyle = '#5c5850';
      cd.beginPath();
      cd.arc(rx, by + 9, 3, 0, Math.PI * 2);
      cd.fill();
    }
  }
  addBakedGrimeAndAO(cd, 256, 256, 813, 0.16);

  // 11. Heavy Front Exit Door Oak
  const [fdC, fd] = makeCanvas(256, 256);
  fd.fillStyle = '#2d1e15';
  fd.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    fd.fillStyle = x % 64 === 0 ? 'rgba(0,0,0,0.28)' : 'rgba(84,56,36,0.14)';
    fd.fillRect(x, 0, 30, 256);
    fd.fillStyle = '#120b07';
    fd.fillRect(x + 30, 0, 2, 256);
  }
  fd.fillStyle = '#1d2024';
  fd.fillRect(0, 46, 256, 16);
  fd.fillRect(0, 192, 256, 16);
  addBakedGrimeAndAO(fd, 256, 256, 809, 0.16);

  // 12. WARPED DECAYING VICTORIAN OAK FLOOR PLANKS + SPECULAR ROUGHNESS MAP (catches golden flashlight beam!)
  const [fwC, fw] = makeCanvas(512, 512);
  const [fwBC, fwB] = makeCanvas(512, 512);
  const [fwRC, fwR] = makeCanvas(512, 512);
  fw.fillStyle = '#4a3c2f';
  fw.fillRect(0, 0, 512, 512);
  fwB.fillStyle = '#808080';
  fwB.fillRect(0, 0, 512, 512);
  fwR.fillStyle = '#c4c4c4';
  fwR.fillRect(0, 0, 512, 512);
  const rFw = seededRand(909);
  for (let y = 0; y < 512; y += 64) {
    const shade = Math.floor(rFw() * 24) - 12;
    fw.fillStyle = `rgb(${82 + shade},${67 + shade},${52 + shade})`;
    fw.fillRect(0, y + 3, 512, 58);
    // Worn traffic sheen catches warm golden beam while plank seams stay matte black
    const sheenG = fwR.createLinearGradient(0, y, 0, y + 64);
    sheenG.addColorStop(0, '#f4f4f4');
    sheenG.addColorStop(0.2, '#969696');
    sheenG.addColorStop(0.5, '#666666');
    sheenG.addColorStop(0.8, '#969696');
    sheenG.addColorStop(1, '#f4f4f4');
    fwR.fillStyle = sheenG;
    fwR.fillRect(0, y + 3, 512, 58);

    // Subtle warped edge catchlight + deep dark gap seam
    fw.fillStyle = 'rgba(172,148,116,0.18)';
    fw.fillRect(0, y + 4, 512, 3);
    fw.fillStyle = '#120d08';
    fw.fillRect(0, y, 512, 5);
    fwB.fillStyle = '#141414';
    fwB.fillRect(0, y, 512, 5);
    fwR.fillStyle = '#fcfcfc';
    fwR.fillRect(0, y, 512, 6);

    const seam = 48 + Math.floor(rFw() * 408);
    fw.fillRect(seam, y, 5, 64);
    fwB.fillRect(seam, y, 5, 64);
    fwR.fillRect(seam, y, 5, 64);
    // Iron nail heads
    fw.fillStyle = '#120e0b';
    fw.fillRect(seam - 13, y + 16, 4, 4);
    fw.fillRect(seam + 12, y + 44, 4, 4);
    // Deep wood grain striations + splinter cracks
    for (let k = 0; k < 52; k++) {
      const gy = y + 4 + rFw() * 54;
      fw.fillStyle = rFw() > 0.44 ? 'rgba(16,11,7,0.28)' : 'rgba(148,128,100,0.16)';
      fw.fillRect(0, gy, 512, 1 + (rFw() > 0.78 ? 1 : 0));
      fwR.fillStyle = rFw() > 0.5 ? 'rgba(220,220,220,0.28)' : 'rgba(78,78,78,0.28)';
      fwR.fillRect(0, gy, 512, 2);
    }
    if (rFw() > 0.42) {
      const cx = 30 + rFw() * 340;
      const cy = y + 14 + rFw() * 36;
      fw.strokeStyle = 'rgba(14,10,6,0.68)';
      fw.lineWidth = 1.5;
      fwB.strokeStyle = '#1a1a1a';
      fwB.lineWidth = 2.5;
      fw.beginPath();
      fwB.beginPath();
      fw.moveTo(cx, cy);
      fwB.moveTo(cx, cy);
      fw.lineTo(cx + 55 + rFw() * 70, cy + (rFw() - 0.5) * 8);
      fwB.lineTo(cx + 55 + rFw() * 70, cy + (rFw() - 0.5) * 8);
      fw.stroke();
      fwB.stroke();
    }
    if (rFw() > 0.32) {
      const kx = 40 + rFw() * 432;
      const ky = y + 18 + rFw() * 28;
      fw.fillStyle = 'rgba(20,13,8,0.56)';
      fw.beginPath();
      fw.ellipse(kx, ky, 15, 7, 0, 0, Math.PI * 2);
      fw.fill();
      fwB.fillStyle = '#363636';
      fwB.beginPath();
      fwB.ellipse(kx, ky, 13, 6, 0, 0, Math.PI * 2);
      fwB.fill();
    }
  }
  addBakedGrimeAndAO(fw, 512, 512, 910, 0.14);

  // 13. Faded Desaturated Crimson Carpet
  const [cpC, cp] = makeCanvas(256, 256);
  cp.fillStyle = '#381e1f';
  cp.fillRect(0, 0, 256, 256);
  cp.strokeStyle = 'rgba(136,112,72,0.24)';
  cp.lineWidth = 4;
  cp.strokeRect(14, 14, 228, 228);
  addBakedGrimeAndAO(cp, 256, 256, 920, 0.16);

  // 14. Grimy Tile Floor
  const [ftC, ft] = makeCanvas(256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const dark = (x / 64 + y / 64) % 2 === 0;
      ft.fillStyle = dark ? '#242725' : '#4f4f46';
      ft.fillRect(x, y, 64, 64);
      ft.strokeStyle = '#111311';
      ft.lineWidth = 2;
      ft.strokeRect(x, y, 64, 64);
    }
  }
  addBakedGrimeAndAO(ft, 256, 256, 930, 0.18);

  // 15. Cellar Stone Floor
  const [fsC, fs] = makeCanvas(256, 256);
  fs.fillStyle = '#242628';
  fs.fillRect(0, 0, 256, 256);
  const rFs = seededRand(940);
  for (let i = 0; i < 420; i++) {
    const shade = 30 + Math.floor(rFs() * 20);
    fs.fillStyle = `rgb(${shade},${shade + 1},${shade + 2})`;
    fs.fillRect(rFs() * 256, rFs() * 256, 3 + rFs() * 8, 3 + rFs() * 8);
  }
  addBakedGrimeAndAO(fs, 256, 256, 941, 0.18);

  // 15b. Damp Courtyard Soil & Sparse Moss Texture
  const [fd2C, fd2] = makeCanvas(256, 256);
  fd2.fillStyle = '#261f18';
  fd2.fillRect(0, 0, 256, 256);
  const rFd2 = seededRand(945);
  for (let i = 0; i < 650; i++) {
    const shade = Math.floor(rFd2() * 22);
    const isMoss = rFd2() > 0.84;
    fd2.fillStyle = isMoss
      ? `rgb(${28 + shade},${42 + shade},${24 + shade})`
      : `rgb(${32 + shade},${25 + shade},${19 + shade})`;
    fd2.fillRect(rFd2() * 256, rFd2() * 256, 2 + rFd2() * 7, 2 + rFd2() * 7);
  }
  addBakedGrimeAndAO(fd2, 256, 256, 946, 0.22);

  // 16. Damp Cracked Slate-Grey Plaster Ceiling (matches moody reference — readable water stains & cracks)
  const [clC, cl] = makeCanvas(256, 256);
  cl.fillStyle = '#484a44';
  cl.fillRect(0, 0, 256, 256);
  const rCl = seededRand(950);
  for (let i = 0; i < 8; i++) {
    const cx = rCl() * 256;
    const cy = rCl() * 256;
    const rad = 32 + rCl() * 58;
    const g = cl.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(26,26,24,0.44)' : 'rgba(104,100,88,0.32)');
    g.addColorStop(1, 'rgba(72,74,68,0)');
    cl.fillStyle = g;
    cl.beginPath();
    cl.arc(cx, cy, rad, 0, Math.PI * 2);
    cl.fill();
  }
  cl.strokeStyle = 'rgba(24,24,21,0.52)';
  cl.lineWidth = 4;
  cl.strokeRect(4, 4, 248, 248);

  // 17. GRANNY TATTERED FLORAL DRESS (512px woven vintage cotton + grime)
  const [gdC, gd] = makeCanvas(512, 512);
  gd.fillStyle = '#484d40';
  gd.fillRect(0, 0, 512, 512);
  // Fine crosshatch linen weave
  for (let i = 0; i < 512; i += 4) {
    gd.fillStyle = i % 8 === 0 ? 'rgba(20,22,16,0.14)' : 'rgba(130,136,112,0.06)';
    gd.fillRect(i, 0, 1, 512);
    gd.fillRect(0, i, 512, 1);
  }
  const rGd = seededRand(1010);
  const petals = ['#8c5f54', '#7b7454', '#a48d6a', '#5d3e38', '#6f7b65'];
  for (let i = 0; i < 340; i++) {
    const fx = rGd() * 512;
    const fy = rGd() * 512;
    const scale = 0.8 + rGd() * 0.7;
    gd.fillStyle = petals[Math.floor(rGd() * petals.length)];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + rGd() * 0.25;
      gd.beginPath();
      gd.ellipse(fx + Math.cos(a) * 8 * scale, fy + Math.sin(a) * 8 * scale, 5.2 * scale, 3.6 * scale, a, 0, Math.PI * 2);
      gd.fill();
    }
    gd.fillStyle = '#241e1a';
    gd.beginPath();
    gd.arc(fx, fy, 3 * scale, 0, Math.PI * 2);
    gd.fill();
  }
  // Vertical fabric folds + damp dirt stains
  for (let fx = 0; fx < 512; fx += 44) {
    const fold = gd.createLinearGradient(fx, 0, fx + 44, 0);
    fold.addColorStop(0, 'rgba(14,12,10,0.22)');
    fold.addColorStop(0.5, 'rgba(210,200,180,0.06)');
    fold.addColorStop(1, 'rgba(14,12,10,0.22)');
    gd.fillStyle = fold;
    gd.fillRect(fx, 0, 44, 512);
  }
  const hemG = gd.createLinearGradient(0, 320, 0, 512);
  hemG.addColorStop(0, 'rgba(18,14,12,0)');
  hemG.addColorStop(0.7, 'rgba(24,14,12,0.52)');
  hemG.addColorStop(1, 'rgba(20,9,9,0.88)');
  gd.fillStyle = hemG;
  gd.fillRect(0, 320, 512, 192);

  // 18. GRANNY RAGGED MAROON KNIT CARDIGAN (512px ribbed knit wool)
  const [gcC, gc] = makeCanvas(512, 512);
  gc.fillStyle = '#4e1f22';
  gc.fillRect(0, 0, 512, 512);
  const rGc = seededRand(1020);
  for (let x = 0; x < 512; x += 8) {
    gc.fillStyle = x % 16 === 0 ? 'rgba(24,8,10,0.42)' : 'rgba(128,62,60,0.22)';
    gc.fillRect(x, 0, 4, 512);
    // Ribbed knit V-stitches
    gc.strokeStyle = 'rgba(165,92,88,0.12)';
    gc.lineWidth = 1.2;
    for (let y = 0; y < 512; y += 12) {
      gc.beginPath();
      gc.moveTo(x, y);
      gc.lineTo(x + 4, y + 7);
      gc.lineTo(x + 8, y);
      gc.stroke();
    }
  }
  for (let i = 0; i < 20; i++) {
    gc.fillStyle = `rgba(22,10,10,${0.32 + rGc() * 0.42})`;
    gc.beginPath();
    gc.ellipse(rGc() * 512, rGc() * 512, 6 + rGc() * 14, 12 + rGc() * 24, rGc() * 0.6, 0, Math.PI * 2);
    gc.fill();
  }

  // 19. GRANNY GAUNT WRINKLED HUMAN FACE (crisp 512px painterly horror portrait)
  const [gfC, gf] = makeCanvas(512, 512);
  const rGf = seededRand(1089);
  const skinBase = gf.createLinearGradient(0, 0, 0, 512);
  skinBase.addColorStop(0, '#9d8f81');
  skinBase.addColorStop(0.42, '#b5a494');
  skinBase.addColorStop(0.75, '#9d8c7c');
  skinBase.addColorStop(1, '#7a6b5d');
  gf.fillStyle = skinBase;
  gf.fillRect(0, 0, 512, 512);

  // Subtle organic skin pores & mottling
  for (let i = 0; i < 950; i++) {
    const px = rGf() * 512;
    const py = rGf() * 512;
    const pr = 0.7 + rGf() * 1.4;
    gf.fillStyle = rGf() > 0.5 ? 'rgba(68,52,42,0.14)' : 'rgba(218,204,190,0.09)';
    gf.fillRect(px, py, pr, pr);
  }

  // Age spots, liver spots & capillary redness
  for (let i = 0; i < 140; i++) {
    const sx = rGf() * 512;
    const sy = rGf() * 512;
    const sr = 3 + rGf() * 18;
    const spot = gf.createRadialGradient(sx, sy, 0, sx, sy, sr);
    const kind = rGf();
    spot.addColorStop(
      0,
      kind > 0.62 ? 'rgba(84,64,50,0.19)' : kind > 0.3 ? 'rgba(118,74,68,0.12)' : 'rgba(210,194,178,0.12)'
    );
    spot.addColorStop(1, 'rgba(120,100,85,0)');
    gf.fillStyle = spot;
    gf.beginPath();
    gf.arc(sx, sy, sr, 0, Math.PI * 2);
    gf.fill();
  }

  // Delicate blue-violet veins along gaunt temples
  gf.strokeStyle = 'rgba(72,76,88,0.22)';
  gf.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    const vx = side < 0 ? 78 : 434;
    gf.beginPath();
    gf.moveTo(vx, 96);
    gf.bezierCurveTo(vx - side * 12, 134, vx + side * 6, 178, vx - side * 14, 224);
    gf.stroke();
    gf.beginPath();
    gf.moveTo(vx - side * 4, 146);
    gf.lineTo(vx - side * 26, 168);
    gf.stroke();
  }

  // Hollowed gaunt temples & sub-cheek shadows
  for (const hx of [104, 408]) {
    const hGrad = gf.createRadialGradient(hx, 304, 12, hx, 304, 108);
    hGrad.addColorStop(0, 'rgba(42,30,26,0.56)');
    hGrad.addColorStop(0.55, 'rgba(58,42,36,0.28)');
    hGrad.addColorStop(1, 'rgba(54,40,34,0)');
    gf.fillStyle = hGrad;
    gf.beginPath();
    gf.arc(hx, 304, 108, 0, Math.PI * 2);
    gf.fill();
  }

  // Sharp bony cheekbone highlights
  for (const cx of [162, 350]) {
    const cGrad = gf.createRadialGradient(cx, 276, 4, cx, 276, 56);
    cGrad.addColorStop(0, 'rgba(226,214,200,0.34)');
    cGrad.addColorStop(1, 'rgba(218,206,192,0)');
    gf.fillStyle = cGrad;
    gf.beginPath();
    gf.arc(cx, 276, 56, 0, Math.PI * 2);
    gf.fill();
  }

  // Deep furrowed forehead wrinkles (layered crease + rim light)
  for (const wy of [108, 132, 156, 180]) {
    gf.strokeStyle = 'rgba(46,34,26,0.48)';
    gf.lineWidth = 4.2;
    gf.beginPath();
    gf.moveTo(118 + (wy - 108) * 0.4, wy);
    gf.quadraticCurveTo(256, wy - 14, 394 - (wy - 108) * 0.4, wy);
    gf.stroke();
    gf.strokeStyle = 'rgba(224,210,194,0.26)';
    gf.lineWidth = 2.0;
    gf.beginPath();
    gf.moveTo(122 + (wy - 108) * 0.4, wy + 4);
    gf.quadraticCurveTo(256, wy - 10, 390 - (wy - 108) * 0.4, wy + 4);
    gf.stroke();
  }

  // Deep scowl creases between eyebrows
  for (const [bx, bend] of [[234, -5], [256, 0], [278, 5]] as const) {
    gf.strokeStyle = 'rgba(40,28,22,0.58)';
    gf.lineWidth = 3.4;
    gf.beginPath();
    gf.moveTo(bx, 174);
    gf.quadraticCurveTo(bx + bend, 206, bx, 236);
    gf.stroke();
  }

  // Deep sunken bruised eye sockets, under-eye bags & sharp crow's feet
  for (const ex of [188, 324]) {
    const dir = ex < 256 ? -1 : 1;
    const eg = gf.createRadialGradient(ex, 238, 10, ex, 238, 70);
    eg.addColorStop(0, 'rgba(12,8,8,0.96)');
    eg.addColorStop(0.42, 'rgba(48,28,32,0.78)');
    eg.addColorStop(0.75, 'rgba(84,64,60,0.38)');
    eg.addColorStop(1, 'rgba(176,162,148,0)');
    gf.fillStyle = eg;
    gf.beginPath();
    gf.arc(ex, 238, 70, 0, Math.PI * 2);
    gf.fill();
    // Double drooping under-eye pouches
    gf.strokeStyle = 'rgba(54,38,32,0.52)';
    gf.lineWidth = 3.6;
    gf.beginPath();
    gf.arc(ex, 242, 46, 0.2 * Math.PI, 0.8 * Math.PI);
    gf.stroke();
    gf.strokeStyle = 'rgba(68,50,42,0.32)';
    gf.lineWidth = 2.4;
    gf.beginPath();
    gf.arc(ex, 250, 56, 0.24 * Math.PI, 0.76 * Math.PI);
    gf.stroke();
    // Crisp crow's feet radiating out
    gf.strokeStyle = 'rgba(52,36,28,0.46)';
    gf.lineWidth = 2.1;
    for (const ang of [-0.45, -0.18, 0.1, 0.36]) {
      gf.beginPath();
      gf.moveTo(ex + dir * 40, 238 + ang * 16);
      gf.lineTo(ex + dir * 82, 238 + ang * 54);
      gf.stroke();
    }
    // Thin scraggly grey eyebrow ridge
    gf.strokeStyle = 'rgba(128,120,112,0.52)';
    gf.lineWidth = 3.0;
    gf.beginPath();
    gf.moveTo(ex - dir * 24, 198);
    gf.quadraticCurveTo(ex, 190, ex + dir * 32, 206);
    gf.stroke();
  }

  // Sculpted hooked nose bridge shadow & nostril shading
  const noseShadow = gf.createLinearGradient(220, 220, 292, 220);
  noseShadow.addColorStop(0, 'rgba(46,32,26,0.44)');
  noseShadow.addColorStop(0.5, 'rgba(226,214,198,0.28)');
  noseShadow.addColorStop(1, 'rgba(46,32,26,0.44)');
  gf.fillStyle = noseShadow;
  gf.fillRect(220, 212, 72, 108);
  for (const nx of [236, 276]) {
    const ng = gf.createRadialGradient(nx, 326, 2, nx, 326, 15);
    ng.addColorStop(0, 'rgba(20,12,10,0.82)');
    ng.addColorStop(1, 'rgba(20,12,10,0)');
    gf.fillStyle = ng;
    gf.beginPath();
    gf.arc(nx, 326, 15, 0, Math.PI * 2);
    gf.fill();
  }

  // Deep gaunt nasolabial folds & jowl creases
  for (const dir of [-1, 1]) {
    gf.strokeStyle = 'rgba(44,30,24,0.66)';
    gf.lineWidth = 5.4;
    gf.beginPath();
    gf.moveTo(256 + dir * 36, 296);
    gf.quadraticCurveTo(256 + dir * 86, 350, 256 + dir * 68, 428);
    gf.stroke();
    gf.strokeStyle = 'rgba(224,210,194,0.24)';
    gf.lineWidth = 2.6;
    gf.beginPath();
    gf.moveTo(256 + dir * 42, 296);
    gf.quadraticCurveTo(256 + dir * 92, 350, 256 + dir * 74, 428);
    gf.stroke();
  }

  // Fine vertical smoker/age lip wrinkles & dark parted mouth
  for (let lx = 198; lx <= 314; lx += 8) {
    gf.strokeStyle = 'rgba(58,38,34,0.38)';
    gf.lineWidth = 1.8;
    gf.beginPath();
    gf.moveTo(lx, 364);
    gf.lineTo(lx + (rGf() - 0.5) * 4, 424);
    gf.stroke();
  }
  const mouthGrad = gf.createRadialGradient(256, 396, 8, 256, 396, 62);
  mouthGrad.addColorStop(0, 'rgba(18,8,10,0.96)');
  mouthGrad.addColorStop(0.55, 'rgba(66,30,30,0.72)');
  mouthGrad.addColorStop(1, 'rgba(130,90,82,0)');
  gf.fillStyle = mouthGrad;
  gf.beginPath();
  gf.ellipse(256, 396, 56, 20, 0, 0, Math.PI * 2);
  gf.fill();
  // Thin weathered upper & lower lips
  gf.strokeStyle = 'rgba(84,42,40,0.82)';
  gf.lineWidth = 6.5;
  gf.beginPath();
  gf.moveTo(198, 394);
  gf.quadraticCurveTo(234, 380, 256, 386);
  gf.quadraticCurveTo(278, 380, 314, 394);
  gf.stroke();
  gf.strokeStyle = 'rgba(98,52,48,0.74)';
  gf.lineWidth = 7.5;
  gf.beginPath();
  gf.moveTo(204, 400);
  gf.quadraticCurveTo(256, 420, 308, 400);
  gf.stroke();
  // Subtle dried dark crimson smear at corner of mouth
  const mg = gf.createRadialGradient(286, 410, 4, 278, 416, 44);
  mg.addColorStop(0, 'rgba(94,14,16,0.52)');
  mg.addColorStop(1, 'rgba(94,14,16,0)');
  gf.fillStyle = mg;
  gf.beginPath();
  gf.arc(278, 416, 44, 0, Math.PI * 2);
  gf.fill();
  // Chin crease & shadowed underside
  gf.strokeStyle = 'rgba(48,36,28,0.48)';
  gf.lineWidth = 3.2;
  gf.beginPath();
  gf.arc(256, 464, 36, 1.15 * Math.PI, 1.85 * Math.PI);
  gf.stroke();

  // 20. Diagonal Volumetric Moonlight Shaft Texture
  const [lsC, ls] = makeCanvas(128, 256);
  const lsG = ls.createLinearGradient(0, 0, 0, 256);
  lsG.addColorStop(0, 'rgba(196,216,238,0.42)');
  lsG.addColorStop(0.55, 'rgba(155,184,212,0.18)');
  lsG.addColorStop(1, 'rgba(130,156,188,0)');
  ls.fillStyle = lsG;
  ls.fillRect(0, 0, 128, 256);
  ls.globalCompositeOperation = 'destination-in';
  const lsH = ls.createLinearGradient(0, 0, 128, 0);
  lsH.addColorStop(0, 'rgba(255,255,255,0)');
  lsH.addColorStop(0.32, 'rgba(255,255,255,1)');
  lsH.addColorStop(0.68, 'rgba(255,255,255,1)');
  lsH.addColorStop(1, 'rgba(255,255,255,0)');
  ls.fillStyle = lsH;
  ls.fillRect(0, 0, 128, 256);
  ls.globalCompositeOperation = 'source-over';

  // 21. FAKE-GI FLOOR LIGHT POOL (Cool Moonlight Bounce — 0 FPS cost ray-traced feel!)
  const [lmC, lm] = makeCanvas(128, 128);
  const lmG = lm.createRadialGradient(64, 64, 4, 64, 64, 62);
  lmG.addColorStop(0, 'rgba(182,208,236,0.34)');
  lmG.addColorStop(0.5, 'rgba(136,166,198,0.12)');
  lmG.addColorStop(1, 'rgba(110,140,175,0)');
  lm.fillStyle = lmG;
  lm.fillRect(0, 0, 128, 128);

  // 22. FAKE-GI FLOOR LIGHT POOL (Warm Tungsten Sconce Bounce — 0 FPS cost!)
  const [lwC, lw] = makeCanvas(128, 128);
  const lwG = lw.createRadialGradient(64, 64, 4, 64, 64, 62);
  lwG.addColorStop(0, 'rgba(255,186,104,0.28)');
  lwG.addColorStop(0.5, 'rgba(205,134,68,0.11)');
  lwG.addColorStop(1, 'rgba(160,96,42,0)');
  lw.fillStyle = lwG;
  lw.fillRect(0, 0, 128, 128);

  // 23. Sconce Glow Billboard Sprite (soft blooming halo without expensive bloom post-processing!)
  const [sgC, sg] = makeCanvas(64, 64);
  const sgG = sg.createRadialGradient(32, 32, 2, 32, 32, 30);
  sgG.addColorStop(0, 'rgba(255,245,220,0.92)');
  sgG.addColorStop(0.28, 'rgba(255,185,105,0.42)');
  sgG.addColorStop(1, 'rgba(255,140,60,0)');
  sg.fillStyle = sgG;
  sg.fillRect(0, 0, 64, 64);

  // 24. Scattered Floor Paper Debris Decal (muted aged parchment so it blends naturally with floorboards)
  const [dpC, dp] = makeCanvas(128, 128);
  const rDp = seededRand(1200);
  for (let i = 0; i < 4; i++) {
    dp.save();
    dp.translate(32 + rDp() * 64, 32 + rDp() * 64);
    dp.rotate((rDp() - 0.5) * Math.PI);
    dp.fillStyle = `rgba(${112 + Math.floor(rDp() * 22)},${104 + Math.floor(rDp() * 18)},${88 + Math.floor(rDp() * 14)},0.74)`;
    dp.fillRect(-16, -12, 32, 24);
    dp.strokeStyle = 'rgba(38,32,26,0.5)';
    dp.lineWidth = 1.5;
    dp.strokeRect(-16, -12, 32, 24);
    dp.restore();
  }

  // 25. Subtle Dark Dried Stain Decal
  const [dsC, ds] = makeCanvas(128, 128);
  const dsg = ds.createRadialGradient(64, 64, 4, 64, 64, 52);
  dsg.addColorStop(0, 'rgba(62,16,16,0.72)');
  dsg.addColorStop(0.6, 'rgba(44,12,12,0.34)');
  dsg.addColorStop(1, 'rgba(26,6,6,0)');
  ds.fillStyle = dsg;
  ds.beginPath();
  ds.arc(64, 64, 54, 0, Math.PI * 2);
  ds.fill();

  // 26. Floating Dust Mote Particle Sprite
  const [dmC, dm] = makeCanvas(32, 32);
  const dmg = dm.createRadialGradient(16, 16, 1, 16, 16, 15);
  dmg.addColorStop(0, 'rgba(220,232,245,0.88)');
  dmg.addColorStop(0.45, 'rgba(195,212,230,0.34)');
  dmg.addColorStop(1, 'rgba(195,212,230,0)');
  dm.fillStyle = dmg;
  dm.fillRect(0, 0, 32, 32);

  // 27. Corner Cobweb Alpha Texture (creepy haunted attic & doorway corners!)
  const [cwC, cw] = makeCanvas(128, 128);
  cw.clearRect(0, 0, 128, 128);
  cw.strokeStyle = 'rgba(218,214,204,0.46)';
  cw.lineWidth = 1.2;
  const rays = 8;
  for (let i = 0; i <= rays; i++) {
    const ang = (i / rays) * (Math.PI * 0.5);
    cw.beginPath();
    cw.moveTo(0, 0);
    cw.lineTo(Math.cos(ang) * 124, Math.sin(ang) * 124);
    cw.stroke();
  }
  for (let r = 20; r <= 112; r += 16) {
    cw.beginPath();
    for (let i = 0; i <= rays; i++) {
      const ang = (i / rays) * (Math.PI * 0.5);
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) cw.moveTo(px, py);
      else {
        const prevAng = ((i - 0.5) / rays) * (Math.PI * 0.5);
        cw.quadraticCurveTo(Math.cos(prevAng) * (r * 0.88), Math.sin(prevAng) * (r * 0.88), px, py);
      }
    }
    cw.stroke();
  }
  const cwDust = cw.createRadialGradient(0, 0, 4, 0, 0, 118);
  cwDust.addColorStop(0, 'rgba(205,200,188,0.22)');
  cwDust.addColorStop(1, 'rgba(205,200,188,0)');
  cw.fillStyle = cwDust;
  cw.fillRect(0, 0, 128, 128);

  const wpNR = canvasToNormalAndRoughness(wpBC, 3.6, 0.58, 0.94);
  const plNR = canvasToNormalAndRoughness(plBC, 3.4, 0.62, 0.96);
  const mhNR = canvasToNormalAndRoughness(mhBC, 3.2, 0.44, 0.86);
  const tlNR = canvasToNormalAndRoughness(tlBC, 3.8, 0.40, 0.88);
  const stNR = canvasToNormalAndRoughness(stBC, 4.4, 0.68, 0.98);
  const atNR = canvasToNormalAndRoughness(atBC, 4.0, 0.66, 0.96);
  const flNR = canvasToNormalAndRoughness(flBC, 3.4, 0.56, 0.94);
  const bkNR = canvasToNormalAndRoughness(bkBC, 3.6, 0.54, 0.90);
  const drNR = canvasToNormalAndRoughness(drBC, 3.5, 0.46, 0.88);
  const clNR = canvasToNormalAndRoughness(clC, 2.8, 0.72, 0.96);

  return {
    wallpaper: reg(configureTex(wpC, true, aniso)),
    wallpaperBump: reg(configureTex(wpBC, false, aniso)),
    wallpaperNormal: reg(configureTex(wpNR.normalCanvas, false, aniso)),
    wallpaperRoughness: reg(configureTex(wpNR.roughCanvas, false, aniso)),
    plasterWall: reg(configureTex(plC, true, aniso)),
    plasterBump: reg(configureTex(plBC, false, aniso)),
    plasterNormal: reg(configureTex(plNR.normalCanvas, false, aniso)),
    plasterRoughness: reg(configureTex(plNR.roughCanvas, false, aniso)),
    mahogany: reg(configureTex(mhC, true, aniso)),
    mahoganyBump: reg(configureTex(mhBC, false, aniso)),
    mahoganyNormal: reg(configureTex(mhNR.normalCanvas, false, aniso)),
    mahoganyRoughness: reg(configureTex(mhNR.roughCanvas, false, aniso)),
    tileWall: reg(configureTex(tlC, true, aniso)),
    tileBump: reg(configureTex(tlBC, false, aniso)),
    tileNormal: reg(configureTex(tlNR.normalCanvas, false, aniso)),
    tileRoughness: reg(configureTex(tlNR.roughCanvas, false, aniso)),
    stoneWall: reg(configureTex(stC, true, aniso)),
    stoneBump: reg(configureTex(stBC, false, aniso)),
    stoneNormal: reg(configureTex(stNR.normalCanvas, false, aniso)),
    stoneRoughness: reg(configureTex(stNR.roughCanvas, false, aniso)),
    atticWood: reg(configureTex(atC, true, aniso)),
    atticBump: reg(configureTex(atBC, false, aniso)),
    atticNormal: reg(configureTex(atNR.normalCanvas, false, aniso)),
    atticRoughness: reg(configureTex(atNR.roughCanvas, false, aniso)),
    floralWall: reg(configureTex(flC, true, aniso)),
    floralBump: reg(configureTex(flBC, false, aniso)),
    floralNormal: reg(configureTex(flNR.normalCanvas, false, aniso)),
    floralRoughness: reg(configureTex(flNR.roughCanvas, false, aniso)),
    bookshelf: reg(configureTex(bkC, true, aniso)),
    bookshelfBump: reg(configureTex(bkBC, false, aniso)),
    bookshelfNormal: reg(configureTex(bkNR.normalCanvas, false, aniso)),
    bookshelfRoughness: reg(configureTex(bkNR.roughCanvas, false, aniso)),
    doorWood: reg(configureTex(drC, true, aniso)),
    doorWoodBump: reg(configureTex(drBC, false, aniso)),
    doorNormal: reg(configureTex(drNR.normalCanvas, false, aniso)),
    doorRoughness: reg(configureTex(drNR.roughCanvas, false, aniso)),
    cellarDoorWood: reg(configureTex(cdC, true, aniso)),
    frontDoorWood: reg(configureTex(fdC, true, aniso)),
    floorWood: reg(configureTex(fwC, true, aniso, 1, 1)),
    floorWoodBump: reg(configureTex(fwBC, false, aniso, 1, 1)),
    floorWoodRoughness: reg(configureTex(fwRC, false, aniso, 1, 1)),
    floorCarpet: reg(configureTex(cpC, true, aniso, 1, 1)),
    floorTile: reg(configureTex(ftC, true, aniso, 1, 1)),
    floorStone: reg(configureTex(fsC, true, aniso, 1, 1)),
    floorDirt: reg(configureTex(fd2C, true, aniso, 1, 1)),
    ceilingPlaster: reg(configureTex(clC, true, aniso, 1, 1)),
    ceilingNormal: reg(configureTex(clNR.normalCanvas, false, aniso, 1, 1)),
    grannyDress: reg(configureTex(gdC, true, aniso)),
    grannyCardigan: reg(configureTex(gcC, true, aniso)),
    grannyFace: reg(configureTex(gfC, true, aniso)),
    lightShaft: reg(configureTex(lsC, true, aniso)),
    lightPoolMoon: reg(configureTex(lmC, true, aniso)),
    lightPoolWarm: reg(configureTex(lwC, true, aniso)),
    sconceGlow: reg(configureTex(sgC, true, aniso)),
    decalPaper: reg(configureTex(dpC, true, aniso)),
    decalStain: reg(configureTex(dsC, true, aniso)),
    dustMote: reg(configureTex(dmC, true, aniso)),
    cobweb: reg(configureTex(cwC, true, aniso)),
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
