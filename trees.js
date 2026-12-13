// Procedural conifers: a straight central leader with whorls of drooping
// branches swept into tapered tubes, clothed in flat needle-spray "frond" cards
// that radiate along each limb (bottlebrush) and are textured as fishbone
// needle combs in the shader. Four evergreen archetypes, each generated once and
// instanced. Geometry is in tree-local meters with the root at the origin.
import * as THREE from 'three';

function mulberry32(seed){
  let a = seed >>> 0;
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0)/4294967296;
  };
}

function orthogonal(v){
  const a = Math.abs(v.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  return new THREE.Vector3().crossVectors(v, a).normalize();
}

export function makeTreeGeometry(seed, P, opts = {}){
  const rng = mulberry32(seed);
  const simpleFrond = !!opts.simpleFrond;
  const tubeSidesScale = opts.tubeSidesScale ?? 1.0;
  const wood = { pos: [], nrm: [], idx: [] };
  const leaf = { pos: [], nrm: [], uv: [], cardC: [], sphereN: [], misc: [], occ: [], idx: [] };

  function addTube(pts, r0, r1, sides){
    sides = Math.max(3, Math.round(sides * tubeSidesScale));
    const base = wood.pos.length/3;
    const n = pts.length;
    const tangents = [];
    for (let i = 0; i < n; i++){
      const a = pts[Math.min(i+1, n-1)], b = pts[Math.max(i-1, 0)];
      tangents.push(new THREE.Vector3().subVectors(a, b).normalize());
    }
    let N = orthogonal(tangents[0]);
    for (let i = 0; i < n; i++){
      N = N.clone().sub(tangents[i].clone().multiplyScalar(N.dot(tangents[i]))).normalize();
      const B = new THREE.Vector3().crossVectors(tangents[i], N);
      const t = i/(n-1);
      // 树干底部自然根膨大，避免直圆柱生硬插入雪地
      const flare = (r0 > 0.08 && i === 0) ? 1.32 : (r0 > 0.08 && i === 1 ? 1.08 : 1.0);
      const r = Math.max((r0*(1-t) + r1*t) * flare, 0.009);
      for (let s = 0; s < sides; s++){
        const a = s/sides*Math.PI*2;
        const rx = N.x*Math.cos(a) + B.x*Math.sin(a);
        const ry = N.y*Math.cos(a) + B.y*Math.sin(a);
        const rz = N.z*Math.cos(a) + B.z*Math.sin(a);
        wood.pos.push(pts[i].x + rx*r, pts[i].y + ry*r, pts[i].z + rz*r);
        wood.nrm.push(rx, ry, rz);
      }
    }
    for (let i = 0; i < n-1; i++) for (let s = 0; s < sides; s++){
      const a = base + i*sides + s, b = base + i*sides + (s+1)%sides;
      wood.idx.push(a, a+sides, b, b, a+sides, b+sides);
    }
  }

  function pointAt(pts, t){
    const f = t*(pts.length-1), i = Math.min(pts.length-2, f|0), u = f-i;
    return pts[i].clone().lerp(pts[i+1], u);
  }
  function dirAt(pts, t){
    const f = t*(pts.length-1), i = Math.min(pts.length-2, f|0);
    return pts[i+1].clone().sub(pts[i]).normalize();
  }
  function coneDir(axis, polar, azim){
    const N = orthogonal(axis), B = new THREE.Vector3().crossVectors(axis, N);
    return axis.clone().multiplyScalar(Math.cos(polar))
      .add(N.multiplyScalar(Math.cos(azim)*Math.sin(polar)))
      .add(B.multiplyScalar(Math.sin(azim)*Math.sin(polar))).normalize();
  }

  // 立体拱弯松针羽片（full: 6 顶点 4 三角形；simpleFrond: 4 顶点 2 三角形，保留下垂弯折且面数直降 50%）
  function addFrond(c, fl, fw, len, wid, occ, sn, rnd){
    const base = leaf.pos.length/3;
    const fn = new THREE.Vector3().crossVectors(fl, fw).normalize();
    const rows = simpleFrond
      ? [
          { vv: 0.0, wf: 0.50, sag: 0.0 },
          { vv: 1.0, wf: 0.24, sag: -0.16 * len },
        ]
      : [
          { vv: 0.0, wf: 0.48, sag: 0.0 },
          { vv: 0.52, wf: 0.44, sag: -0.06 * len },
          { vv: 1.0, wf: 0.20, sag: -0.17 * len },
        ];
    for (const row of rows){
      for (const uu of [-1, 1]){
        const wfac = wid * row.wf;
        const px = c.x + fl.x*row.vv*len + fw.x*uu*wfac;
        const py = c.y + fl.y*row.vv*len + fw.y*uu*wfac + row.sag;
        const pz = c.z + fl.z*row.vv*len + fw.z*uu*wfac;
        leaf.pos.push(px, py, pz);
        leaf.nrm.push(fn.x, fn.y, fn.z);
        leaf.uv.push(uu*0.5 + 0.5, row.vv);
        leaf.cardC.push(c.x, c.y, c.z);
        leaf.sphereN.push(sn.x, sn.y, sn.z);
        leaf.misc.push(rnd.h, rnd.b, rnd.s, rnd.ph);
        leaf.occ.push(occ);
      }
    }
    if (simpleFrond) {
      leaf.idx.push(base, base+1, base+3, base, base+3, base+2);
    } else {
      leaf.idx.push(
        base, base+1, base+3, base, base+3, base+2,
        base+2, base+3, base+5, base+2, base+5, base+4,
      );
    }
  }

  function clotheBranch(pts, level){
    // total polyline length, to scale frond count
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i-1]);
    const count = Math.max(3, Math.round(P.frondDensity*len));
    const around = level === 0 ? 3 : 2;
    for (let k = 0; k <= count; k++){
      const t = 0.04 + 0.98*k/count;            // fronds run to the very tip → no bare sticks
      const c = pointAt(pts, t);
      const tau = dirAt(pts, t);
      const fl = tau.clone(); fl.y -= P.frondDroop; fl.normalize();
      const occ = Math.min(Math.hypot(c.x, c.z)/P.crownR, 1.0);
      const sn = new THREE.Vector3(c.x, P.crownR*0.4, c.z);
      if (sn.lengthSq() < 1e-5) sn.set(0, 1, 0); else sn.normalize();
      const tip = 0.7 + 0.4*(1.0 - t);          // fuller near the limb's base
      for (let r = 0; r < around; r++){
        const roll = (r/Math.max(around,1))*Math.PI*2 + rng()*1.4;
        const fw = orthogonal(fl).applyAxisAngle(fl, roll);
        addFrond(c, fl, fw, P.frondLen*tip*(0.8 + rng()*0.5), P.frondW*(0.7 + rng()*0.6),
          occ, sn, { h: rng(), b: rng(), s: rng(), ph: rng() });
      }
    }
  }

  function branch(origin, dir, len, rad, level){
    const segs = level === 0 ? 4 : 3;
    const pts = [origin.clone()];
    let d = dir.clone(), p = origin.clone();
    for (let i = 1; i <= segs; i++){
      d = d.clone();
      d.x += (rng()-0.5)*P.wiggle*0.20;
      d.z += (rng()-0.5)*P.wiggle*0.20;
      d.y -= P.droop*(0.16 + level*0.10);   // sags more toward the tip and on sub-twigs
      d.normalize();
      p = p.clone().addScaledVector(d, len/segs);
      pts.push(p.clone());
    }
    addTube(pts, rad, rad*0.28, level === 0 ? 4 : 3);
    clotheBranch(pts, level);
    if (level < P.levels){
      const kids = P.children + ((rng()*2)|0);
      for (let k = 0; k < kids; k++){
        const t = 0.30 + 0.60*(k + rng()*0.6)/kids;
        const sd = coneDir(dirAt(pts, t), 0.55 + rng()*0.45, k*2.39996 + rng()*1.2);
        sd.y -= P.droop*0.35; sd.normalize();
        branch(pointAt(pts, t), sd, len*0.52*(0.7 + rng()*0.4), Math.max(rad*0.45, 0.010), level+1);
      }
    }
  }

  // ── central leader: a near-straight trunk tapering to a spire ──────────────
  const axis = new THREE.Vector3((rng()-0.5)*P.lean, 1, (rng()-0.5)*P.lean).normalize();
  const trunk = [new THREE.Vector3(0, 0, 0)];
  {
    let p = new THREE.Vector3(0, 0, 0), d = axis.clone();
    const segs = 8;
    for (let i = 1; i <= segs; i++){
      d = d.clone();
      d.x += (rng()-0.5)*P.wiggle*0.05;
      d.z += (rng()-0.5)*P.wiggle*0.05;
      d.normalize();
      p = p.clone().addScaledVector(d, P.height/segs);
      trunk.push(p.clone());
    }
  }
  addTube(trunk, P.radius, P.radius*0.08, 7);

  // ── 不规则多层放射状厚雪压弯枝干（彻底打破死板圆锥轮廓）──
  for (let w = 0; w < P.whorls; w++){
    const ty = (w + 0.45 + (rng() - 0.5)*0.22) / P.whorls;
    const clampedTy = Math.max(0.08, Math.min(0.96, ty));
    // 加入不规则轮廓起伏与厚雪压弯下垂
    const organicWave = 0.84 + 0.34 * Math.sin(w * 1.9 + rng() * 1.2);
    const coneR = P.crownR * Math.pow(1 - clampedTy, P.taper) * organicWave;
    if (coneR < 0.08) continue;
    const origin = pointAt(trunk, clampedTy);
    const n = P.perWhorl + ((rng()*2)|0);
    const az0 = rng()*Math.PI*2;
    for (let b = 0; b < n; b++){
      if (w > 2 && rng() < 0.10) continue; // 偶发自然缺枝形成通透层次
      const az = az0 + b/n*Math.PI*2 + (rng()-0.5)*0.55;
      const droop = P.droop*(0.62 + (1 - clampedTy)*0.95);
      const dir = new THREE.Vector3(Math.cos(az), -droop, Math.sin(az)).normalize();
      const len = coneR*(0.76 + rng()*0.52);
      branch(origin, dir, len, Math.max(P.radius*0.34*(1 - clampedTy*0.5), 0.011), 0);
    }
  }
  // a compact tuft of short fronds finishing the spire (not a flame)
  for (let k = 0; k < 9; k++){
    const c = pointAt(trunk, 0.86 + rng()*0.10);
    const fl = new THREE.Vector3((rng()-0.5)*0.9, 1, (rng()-0.5)*0.9).normalize();
    const fw = orthogonal(fl).applyAxisAngle(fl, rng()*6.283);
    const sn = new THREE.Vector3(c.x, P.crownR, c.z);
    addFrond(c, fl, fw, P.frondLen*(0.32 + rng()*0.22), P.frondW*(0.55 + rng()*0.35),
      0.9, sn.lengthSq() < 1e-5 ? new THREE.Vector3(0,1,0) : sn.normalize(),
      { h: rng(), b: rng(), s: rng(), ph: rng() });
  }

  const top = trunk[trunk.length-1].y;

  const woodGeo = new THREE.BufferGeometry();
  woodGeo.setAttribute('position', new THREE.Float32BufferAttribute(wood.pos, 3));
  woodGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wood.nrm, 3));
  woodGeo.setIndex(wood.idx);

  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leaf.pos, 3));
  leafGeo.setAttribute('normal', new THREE.Float32BufferAttribute(leaf.nrm, 3));
  leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(leaf.uv, 2));
  leafGeo.setAttribute('aCardC', new THREE.Float32BufferAttribute(leaf.cardC, 3));
  leafGeo.setAttribute('aSphereN', new THREE.Float32BufferAttribute(leaf.sphereN, 3));
  leafGeo.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf.misc, 4));
  leafGeo.setAttribute('aOcc', new THREE.Float32BufferAttribute(leaf.occ, 1));
  leafGeo.setIndex(leaf.idx);

  return { woodGeo, leafGeo, cards: leaf.idx.length/6, crownY: top };
}

// 远山超轻量 3D 针叶树 LOD2（仅 ~52 三角形/棵，自带全部 treeLeafFrag 属性，雪帽/风摆/雾效无缝衔接）
function makeFarConiferLOD2(seed, P){
  const rng = mulberry32(seed + 7919);
  const wood = { pos: [], nrm: [], idx: [] };
  const leaf = { pos: [], nrm: [], uv: [], cardC: [], sphereN: [], misc: [], occ: [], idx: [] };
  const H = P.height || 7.5;
  const R = P.crownR || 1.9;
  const r0 = P.radius || 0.14;

  // 4 棱锥树干（8 三角形）
  const sides = 4;
  for (let row = 0; row < 2; row++){
    const y = row === 0 ? 0 : H * 0.85;
    const rr = row === 0 ? r0 * 1.2 : r0 * 0.18;
    for (let s = 0; s < sides; s++){
      const a = (s / sides) * Math.PI * 2;
      const nx = Math.cos(a), nz = Math.sin(a);
      wood.pos.push(nx * rr, y, nz * rr);
      wood.nrm.push(nx, 0.1, nz);
    }
  }
  for (let s = 0; s < sides; s++){
    const a = s, b = (s + 1) % sides;
    wood.idx.push(a, a + sides, b, b, a + sides, b + sides);
  }

  // 1) 4 层星形交叉针叶树冠卡（利用 treeLeafFrag 原生尖塔包络与鱼骨锯齿，远景自然饱满）
  const tiers = 4;
  for (let t = 0; t < tiers; t++){
    const f0 = 0.12 + (t / tiers) * 0.68;
    const f1 = Math.min(1.04, f0 + 0.36);
    const y0 = H * f0;
    const y1 = H * f1;
    const rad = R * Math.pow(1 - f0 * 0.82, P.taper * 0.72) * (1.02 + rng() * 0.14);
    const blades = t < 2 ? 3 : 2;
    const azBase = rng() * Math.PI;
    for (let b = 0; b < blades; b++){
      const az = azBase + (b / blades) * Math.PI;
      const dx = Math.cos(az), dz = Math.sin(az);
      const nx = -dz * 0.72, ny = 0.69, nz = dx * 0.72;
      const base = leaf.pos.length / 3;
      const rh = rng(), rb = rng(), rs = rng(), rph = rng();
      const occ = 0.42 + (t / tiers) * 0.58;
      const verts = [
        [-dx * rad, y0, -dz * rad, 0.0, 0.0],
        [ dx * rad, y0,  dz * rad, 1.0, 0.0],
        [ dx * rad * 0.92, y1,  dz * rad * 0.92, 1.0, 1.0],
        [-dx * rad * 0.92, y1, -dz * rad * 0.92, 0.0, 1.0],
      ];
      for (const [px, py, pz, u, v] of verts){
        const snLen = Math.hypot(px, R * 0.65, pz) || 1;
        leaf.pos.push(px, py, pz);
        leaf.nrm.push(nx, ny, nz);
        leaf.uv.push(u, v);
        leaf.cardC.push(0, (y0 + y1) * 0.5, 0);
        leaf.sphereN.push(px / snLen, (R * 0.65) / snLen, pz / snLen);
        leaf.misc.push(rh, rb, rs, rph);
        leaf.occ.push(occ);
      }
      leaf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  // 2) 补 6 片斜向外展的伞状承雪枝裙（俯视或远眺时树冠厚雪层次更立体）
  for (let s = 0; s < 6; s++){
    const f = 0.26 + (s / 6) * 0.56;
    const yC = H * f;
    const rad = R * Math.pow(1 - f * 0.85, P.taper * 0.78) * 1.08;
    const az = s * 2.39996 + rng() * 0.5;
    const fx = Math.cos(az), fz = Math.sin(az);
    const wx = -fz, wz = fx;
    const base = leaf.pos.length / 3;
    const rh = rng(), rb = rng(), rs = rng(), rph = rng();
    const occ = 0.55 + 0.45 * f;
    const w = rad * 0.72;
    const verts = [
      [-wx * w, yC + 0.25, -wz * w, 0.0, 0.0],
      [ wx * w, yC + 0.25,  wz * w, 1.0, 0.0],
      [fx * rad + wx * w * 0.65, yC - 0.35, fz * rad + wz * w * 0.65, 1.0, 1.0],
      [fx * rad - wx * w * 0.65, yC - 0.35, fz * rad - wz * w * 0.65, 0.0, 1.0],
    ];
    for (const [px, py, pz, u, v] of verts){
      const snLen = Math.hypot(px, R * 0.8, pz) || 1;
      leaf.pos.push(px, py, pz);
      leaf.nrm.push(fx * 0.35, 0.92, fz * 0.35);
      leaf.uv.push(u, v);
      leaf.cardC.push(fx * rad * 0.4, yC, fz * rad * 0.4);
      leaf.sphereN.push(px / snLen, (R * 0.8) / snLen, pz / snLen);
      leaf.misc.push(rh, rb, rs, rph);
      leaf.occ.push(occ);
    }
    leaf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const woodGeo = new THREE.BufferGeometry();
  woodGeo.setAttribute('position', new THREE.Float32BufferAttribute(wood.pos, 3));
  woodGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wood.nrm, 3));
  woodGeo.setIndex(wood.idx);

  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leaf.pos, 3));
  leafGeo.setAttribute('normal', new THREE.Float32BufferAttribute(leaf.nrm, 3));
  leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(leaf.uv, 2));
  leafGeo.setAttribute('aCardC', new THREE.Float32BufferAttribute(leaf.cardC, 3));
  leafGeo.setAttribute('aSphereN', new THREE.Float32BufferAttribute(leaf.sphereN, 3));
  leafGeo.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf.misc, 4));
  leafGeo.setAttribute('aOcc', new THREE.Float32BufferAttribute(leaf.occ, 1));
  leafGeo.setIndex(leaf.idx);
  return { woodGeo, leafGeo, cards: leaf.idx.length / 6, crownY: H };
}

export function makeTreeLODGeometries(seed, P){
  // LOD0 近景英雄树：砍掉 2 级细枝爆炸（pine 8.2万面 -> ~3,400 面），加宽针叶羽片保持 100% 饱满蓬松
  const p0 = {
    ...P,
    levels: Math.min(P.levels, 1),
    children: Math.min(P.children, 1),
    whorls: Math.max(7, Math.round(P.whorls * 0.78)),
    perWhorl: Math.max(4, Math.round(P.perWhorl * 0.78)),
    frondDensity: P.frondDensity * 0.50,
    frondLen: P.frondLen * 1.18,
    frondW: P.frondW * 1.28,
  };
  // LOD1 中景林带：仅保留主枝 + 稀疏宽松针簇（~380–650 面/棵）
  const p1 = {
    ...P,
    levels: 0,
    children: 0,
    whorls: Math.max(5, Math.round(P.whorls * 0.52)),
    perWhorl: Math.max(4, Math.round(P.perWhorl * 0.65)),
    frondDensity: P.frondDensity * 0.28,
    frondLen: P.frondLen * 1.55,
    frondW: P.frondW * 1.65,
  };
  return [
    makeTreeGeometry(seed, p0, { simpleFrond: true, tubeSidesScale: 0.72 }),
    makeTreeGeometry(seed + 101, p1, { simpleFrond: true, tubeSidesScale: 0.60 }),
    makeFarConiferLOD2(seed + 211, P),
  ];
}

// Evergreen conifers — sorted spruce/fir up high, pine mid-slope, saplings low.
export const ARCHETYPES = [
  { name: 'spruce', seed: 11, bark: [0.26, 0.20, 0.16], bark2: [0.14, 0.11, 0.085],
    P: { height: 7.6, radius: 0.14, lean: 0.04, wiggle: 0.55,
         whorls: 17, perWhorl: 6, crownR: 2.05, taper: 0.92, droop: 0.65,
         levels: 1, children: 2, frondDensity: 8.2, frondLen: 0.64, frondW: 0.36, frondDroop: 0.52 } },
  { name: 'fir', seed: 23, bark: [0.30, 0.24, 0.18], bark2: [0.17, 0.13, 0.10],
    P: { height: 6.8, radius: 0.12, lean: 0.03, wiggle: 0.45,
         whorls: 16, perWhorl: 7, crownR: 1.58, taper: 1.08, droop: 0.36,
         levels: 1, children: 2, frondDensity: 8.6, frondLen: 0.55, frondW: 0.32, frondDroop: 0.30 } },
  { name: 'pine', seed: 37, bark: [0.34, 0.25, 0.17], bark2: [0.20, 0.14, 0.10],
    P: { height: 8.8, radius: 0.15, lean: 0.07, wiggle: 0.7,
         whorls: 13, perWhorl: 7, crownR: 2.38, taper: 1.22, droop: 0.22,
         levels: 2, children: 3, frondDensity: 8.0, frondLen: 0.82, frondW: 0.36, frondDroop: 0.18 } },
  { name: 'sapling', seed: 53, bark: [0.27, 0.21, 0.16], bark2: [0.16, 0.12, 0.09],
    P: { height: 2.05, radius: 0.052, lean: 0.10, wiggle: 0.8,
         whorls: 9, perWhorl: 5, crownR: 0.76, taper: 1.0, droop: 0.36,
         levels: 1, children: 1, frondDensity: 8.0, frondLen: 0.42, frondW: 0.26, frondDroop: 0.35 } },
];
