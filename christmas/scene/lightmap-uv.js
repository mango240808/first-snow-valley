import * as THREE from "../../vendor/three.module.min.js";

/**
 * Phase 2: Deterministic Non-Overlapping Dual-UV (`uv1`) Lightmap Atlas Packer
 * + Self-Contained GLB 2.0 Bake Proxy Exporter for Blender Cycles Path-Tracing.
 *
 * Design guarantees:
 * 1. Runs BEFORE `batchStaticMeshes(root)` so every architectural piece & major
 *    furniture primitive is cleanly separated into 6 cardinal-normal charts.
 * 2. Reserves an 8px border around the 1024x1024 atlas so `(0, 0)` is strictly
 *    outside all charts; any unmapped dynamic mesh sharing a material defaults
 *    to `uv1 = (0, 0)` and cleanly skips lightmap/AO at runtime.
 * 3. 100% deterministic ordering -> bit-identical `uv1` across reloads & builds.
 */

const DYNAMIC_INTERACTIONS = new Set([
  "toggle-curtains",
  "window-frost",
  "shredded-photo-tree",
  "carousel",
  "jack-in-box",
  "pet-cat",
  "stocking-surprise",
  "candle",
  "drink-cocoa",
  "cookies",
  "table-gift",
  "nutcracker",
  "snowglobe",
  "clock-chime",
  "toggle-chandelier",
  "gramophone",
  "add-firewood",
  "toggle-tree-lights",
  "tree-star",
  "musicbox-object",
  "open-diary",
  "telescope",
]);

const EXCLUDE_GROUP_NAMES = new Set([
  "nordic-outside",
  "christmas-tree",
  "iron-chandelier",
  "wall-sconce",
  "shredded-photo-tree",
  "gramophone-cabinet",
  "brass-telescope",
]);

function isExcludedFromLightmap(obj, rootObj) {
  let cur = obj;
  while (cur && cur !== rootObj) {
    const ud = cur.userData;
    if (ud && (ud.dynamic || ud.noLightmap || ud.curtainBase)) return true;
    if (ud && ud.interaction && DYNAMIC_INTERACTIONS.has(ud.interaction)) return true;
    if (cur.name && EXCLUDE_GROUP_NAMES.has(cur.name)) return true;
    cur = cur.parent;
  }
  return false;
}

function getDominantAxisBucket(nx, ny, nz) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ax >= ay && ax >= az) return nx >= 0 ? 0 : 1; // +X / -X
  if (ay >= ax && ay >= az) return ny >= 0 ? 2 : 3; // +Y / -Y
  return nz >= 0 ? 4 : 5;                           // +Z / -Z
}

function projectToBucketPlane(bucket, x, y, z) {
  if (bucket <= 1) return [z, y]; // ±X -> (z, y)
  if (bucket <= 3) return [x, z]; // ±Y -> (x, z)
  return [x, y];                  // ±Z -> (x, y)
}

/**
 * Shelf packer with binary-searched global scale factor.
 * Guarantees 0 overlap and strict margin between every chart.
 */
function packChartsShelf(charts, atlasRes, borderPx) {
  const usable = atlasRes - borderPx * 2;
  const sorted = charts.slice().sort((a, b) => {
    const am = Math.max(a.rawW, a.rawH);
    const bm = Math.max(b.rawW, b.rawH);
    if (bm !== am) return bm - am;
    if (b.area !== a.area) return b.area - a.area;
    if (a.meshIdx !== b.meshIdx) return a.meshIdx - b.meshIdx;
    return a.bucket - b.bucket;
  });

  function tryPack(scale, commit) {
    let x = borderPx;
    let y = borderPx;
    let rowH = 0;
    for (let i = 0; i < sorted.length; i++) {
      const c = sorted[i];
      const pw = Math.max(4, Math.ceil(c.rawW * scale));
      const ph = Math.max(4, Math.ceil(c.rawH * scale));
      // Large architectural charts get wider padding (>= 10px gap), tiny trims get 4px gap
      const pad = (pw >= 28 || ph >= 28) ? 6 : 3;
      const boxW = pw + pad * 2;
      const boxH = ph + pad * 2;
      if (boxW > usable || boxH > usable) return false;
      if (x + boxW > atlasRes - borderPx) {
        x = borderPx;
        y += rowH;
        rowH = 0;
      }
      if (y + boxH > atlasRes - borderPx) return false;
      if (commit) {
        c.px = x + pad;
        c.py = y + pad;
        c.pw = pw;
        c.ph = ph;
        c.pad = pad;
      }
      x += boxW;
      if (boxH > rowH) rowH = boxH;
    }
    return true;
  }

  let lo = 2.0;
  let hi = 400.0;
  while (tryPack(hi, false) && hi < 2000) hi *= 1.5;
  while (!tryPack(lo, false) && lo > 0.2) lo *= 0.5;

  for (let it = 0; it < 24; it++) {
    const mid = (lo + hi) * 0.5;
    if (tryPack(mid, false)) lo = mid;
    else hi = mid;
  }
  const ok = tryPack(lo, true);
  let usedPx = 0;
  for (const c of sorted) usedPx += (c.pw || 0) * (c.ph || 0);
  return { ok, scale: lo, fillRatio: usedPx / (atlasRes * atlasRes) };
}

export function assignCabinLightmapUVs(root, opts = {}) {
  const atlasRes = opts.atlasRes || 1024;
  const borderPx = opts.borderPx || 8;

  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();
  const normMat = new THREE.Matrix3();

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  const candidates = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || Array.isArray(o.material)) return;
    if (!o.visible) return;
    const m = o.material;
    if (m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial) return;
    const emissiveLum = m.emissive ? (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) : 0;
    if (emissiveLum > 0.35) return;
    if (!o.geometry.attributes?.position) return;
    if (isExcludedFromLightmap(o, root)) return;
    candidates.push(o);
  });

  const allCharts = [];
  const meshRecords = [];

  for (let meshIdx = 0; meshIdx < candidates.length; meshIdx++) {
    const mesh = candidates[meshIdx];
    const srcGeo = mesh.geometry;
    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }

    relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
    normMat.getNormalMatrix(relMat);

    const pos = geo.attributes.position;
    const triCount = Math.floor(pos.count / 3);
    if (triCount <= 0) {
      geo.dispose();
      continue;
    }

    const buckets = Array.from({ length: 6 }, () => ({
      tris: [],
      uMin: Infinity,
      uMax: -Infinity,
      vMin: Infinity,
      vMax: -Infinity,
      area: 0,
    }));

    let meshTotalArea = 0;
    const localCoords = new Float32Array(pos.count * 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(relMat);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(relMat);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(relMat);

      localCoords[i0 * 3] = vA.x; localCoords[i0 * 3 + 1] = vA.y; localCoords[i0 * 3 + 2] = vA.z;
      localCoords[i1 * 3] = vB.x; localCoords[i1 * 3 + 1] = vB.y; localCoords[i1 * 3 + 2] = vB.z;
      localCoords[i2 * 3] = vC.x; localCoords[i2 * 3 + 1] = vC.y; localCoords[i2 * 3 + 2] = vC.z;

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      fn.crossVectors(e1, e2);
      const triArea = fn.length() * 0.5;
      meshTotalArea += triArea;

      const bIdx = triArea > 1e-9
        ? getDominantAxisBucket(fn.x, fn.y, fn.z)
        : 2;
      const bk = buckets[bIdx];
      bk.tris.push(t);
      bk.area += triArea;

      const p0 = projectToBucketPlane(bIdx, vA.x, vA.y, vA.z);
      const p1 = projectToBucketPlane(bIdx, vB.x, vB.y, vB.z);
      const p2 = projectToBucketPlane(bIdx, vC.x, vC.y, vC.z);
      bk.uMin = Math.min(bk.uMin, p0[0], p1[0], p2[0]);
      bk.uMax = Math.max(bk.uMax, p0[0], p1[0], p2[0]);
      bk.vMin = Math.min(bk.vMin, p0[1], p1[1], p2[1]);
      bk.vMax = Math.max(bk.vMax, p0[1], p1[1], p2[1]);
    }

    // Skip ultra-tiny sub-centimeter nuts/bolts so architectural surfaces keep high texel density
    if (meshTotalArea < 0.025) {
      geo.dispose();
      continue;
    }

    const meshCharts = [];
    for (let b = 0; b < 6; b++) {
      const bk = buckets[b];
      if (bk.tris.length === 0) continue;
      const wM = Math.max(bk.uMax - bk.uMin, 0.005);
      const hM = Math.max(bk.vMax - bk.vMin, 0.005);
      // Slight sub-linear area weighting keeps floor/walls crisp while giving furniture generous texels
      const areaWeight = Math.pow(Math.max(wM * hM, 0.0025), -0.10);
      const chart = {
        meshIdx,
        bucket: b,
        tris: bk.tris,
        uMin: bk.uMin,
        uMax: bk.uMax,
        vMin: bk.vMin,
        vMax: bk.vMax,
        wM,
        hM,
        area: bk.area,
        rawW: Math.max(0.03, wM * areaWeight),
        rawH: Math.max(0.03, hM * areaWeight),
        px: 0,
        py: 0,
        pw: 0,
        ph: 0,
      };
      meshCharts.push(chart);
      allCharts.push(chart);
    }

    meshRecords.push({ mesh, geo, localCoords, charts: meshCharts });
  }

  const packRes = packChartsShelf(allCharts, atlasRes, borderPx);

  let minU = 1, minV = 1, maxU = 0, maxV = 0;
  let totalVerts = 0;

  for (const rec of meshRecords) {
    const { mesh, geo, localCoords, charts } = rec;
    const count = geo.attributes.position.count;
    const uv1Arr = new Float32Array(count * 2);

    for (const c of charts) {
      const du = Math.max(c.uMax - c.uMin, 1e-5);
      const dv = Math.max(c.vMax - c.vMin, 1e-5);
      // Inset by 0.5 texel so bilinear sampling stays cleanly inside chart bounds
      const u0 = (c.px + 0.5) / atlasRes;
      const v0 = (c.py + 0.5) / atlasRes;
      const uSpan = Math.max(1, c.pw - 1) / atlasRes;
      const vSpan = Math.max(1, c.ph - 1) / atlasRes;

      for (let k = 0; k < c.tris.length; k++) {
        const t = c.tris[k];
        for (let corner = 0; corner < 3; corner++) {
          const vi = t * 3 + corner;
          const lx = localCoords[vi * 3];
          const ly = localCoords[vi * 3 + 1];
          const lz = localCoords[vi * 3 + 2];
          const [pu, pv] = projectToBucketPlane(c.bucket, lx, ly, lz);
          const nu = u0 + ((pu - c.uMin) / du) * uSpan;
          const nv = v0 + ((pv - c.vMin) / dv) * vSpan;
          uv1Arr[vi * 2] = nu;
          uv1Arr[vi * 2 + 1] = nv;
          if (nu < minU) minU = nu;
          if (nv < minV) minV = nv;
          if (nu > maxU) maxU = nu;
          if (nv > maxV) maxV = nv;
        }
      }
    }

    geo.setAttribute("uv1", new THREE.BufferAttribute(uv1Arr, 2));
    mesh.geometry.dispose?.();
    mesh.geometry = geo;
    mesh.userData.hasLightmapUV = true;
    totalVerts += count;
  }

  return {
    atlasRes,
    meshCount: meshRecords.length,
    chartCount: allCharts.length,
    totalVerts,
    packOk: packRes.ok,
    packScale: +packRes.scale.toFixed(2),
    fillRatio: +packRes.fillRatio.toFixed(3),
    uvBounds: {
      minU: +minU.toFixed(4),
      minV: +minV.toFixed(4),
      maxU: +maxU.toFixed(4),
      maxV: +maxV.toFixed(4),
    },
  };
}

/**
 * Estimates average linear albedo of a material for accurate Cycles color bleeding
 * (e.g. crimson rug, warm oak floor, forest-green wainscot, spruce walls).
 */
function sampleMaterialLinearAlbedo(mat) {
  const c = mat.color ? mat.color.clone() : new THREE.Color(0.65, 0.65, 0.65);
  let r = c.r;
  let g = c.g;
  let b = c.b;
  if (mat.map && mat.map.image && typeof document !== "undefined") {
    try {
      const img = mat.map.image;
      const cv = document.createElement("canvas");
      cv.width = 16;
      cv.height = 16;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 20) continue;
        // sRGB -> linear approx
        sr += Math.pow(data[i] / 255, 2.2);
        sg += Math.pow(data[i + 1] / 255, 2.2);
        sb += Math.pow(data[i + 2] / 255, 2.2);
        n++;
      }
      if (n > 0) {
        r *= sr / n;
        g *= sg / n;
        b *= sb / n;
      }
    } catch (_) {}
  }
  return [
    Math.max(0.02, Math.min(0.92, r)),
    Math.max(0.02, Math.min(0.92, g)),
    Math.max(0.02, Math.min(0.92, b)),
    1.0,
  ];
}

/**
 * Builds a minimal, standards-compliant binary GLB 2.0 containing all static cabin
 * lightmapped meshes in `root` local space with:
 * - POSITION
 * - NORMAL
 * - TEXCOORD_0 = (uv1.x, 1.0 - uv1.y)  -> Blender glTF importer restores v = uv1.y
 * - Accurate linear baseColorFactor for Cycles multi-bounce color bleeding
 */
export function buildCabinBakeProxyGLB(root, anchors = {}) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();
  const normMat = new THREE.Matrix3();
  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();

  const primitives = [];
  const materials = [];
  const matIndexMap = new Map();
  const accessors = [];
  const bufferViews = [];
  const binChunks = [];
  let binOffset = 0;

  function appendBufferView(typedArray, target) {
    const u8 = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (binOffset % 4)) % 4;
    if (pad > 0) {
      binChunks.push(new Uint8Array(pad));
      binOffset += pad;
    }
    const bvIdx = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: binOffset,
      byteLength: u8.byteLength,
      ...(target ? { target } : {}),
    });
    binChunks.push(u8.slice());
    binOffset += u8.byteLength;
    return bvIdx;
  }

  let exportedMeshes = 0;
  let exportedTris = 0;

  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || Array.isArray(o.material)) return;
    if (!o.userData?.hasLightmapUV || !o.geometry.attributes?.uv1) return;

    const geo = o.geometry;
    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    const uv1Attr = geo.attributes.uv1;
    const count = posAttr.count;
    if (count < 3) return;

    relMat.multiplyMatrices(invRoot, o.matrixWorld);
    normMat.getNormalMatrix(relMat);

    const posArr = new Float32Array(count * 3);
    const normArr = new Float32Array(count * 3);
    const uvArr = new Float32Array(count * 2);

    const minP = [Infinity, Infinity, Infinity];
    const maxP = [-Infinity, -Infinity, -Infinity];

    for (let i = 0; i < count; i++) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(relMat);
      posArr[i * 3] = tmpV.x;
      posArr[i * 3 + 1] = tmpV.y;
      posArr[i * 3 + 2] = tmpV.z;
      if (tmpV.x < minP[0]) minP[0] = tmpV.x;
      if (tmpV.y < minP[1]) minP[1] = tmpV.y;
      if (tmpV.z < minP[2]) minP[2] = tmpV.z;
      if (tmpV.x > maxP[0]) maxP[0] = tmpV.x;
      if (tmpV.y > maxP[1]) maxP[1] = tmpV.y;
      if (tmpV.z > maxP[2]) maxP[2] = tmpV.z;

      if (normAttr) {
        tmpN.fromBufferAttribute(normAttr, i).applyMatrix3(normMat).normalize();
      } else {
        tmpN.set(0, 1, 0);
      }
      normArr[i * 3] = tmpN.x;
      normArr[i * 3 + 1] = tmpN.y;
      normArr[i * 3 + 2] = tmpN.z;

      // glTF TEXCOORD_0 has V=0 at top; Blender flips V on import -> write (1 - uv1.y)
      // so Blender UVMap has exact v_blender == uv1.y (0 = bottom of baked image)
      uvArr[i * 2] = uv1Attr.getX(i);
      uvArr[i * 2 + 1] = 1.0 - uv1Attr.getY(i);
    }

    let matIdx = matIndexMap.get(o.material.uuid);
    if (matIdx === undefined) {
      matIdx = materials.length;
      matIndexMap.set(o.material.uuid, matIdx);
      const baseColorFactor = sampleMaterialLinearAlbedo(o.material);
      materials.push({
        name: o.material.name || `cabin_mat_${matIdx}`,
        pbrMetallicRoughness: {
          baseColorFactor,
          metallicFactor: Math.min(0.6, o.material.metalness || 0),
          roughnessFactor: Math.max(0.35, Math.min(0.95, o.material.roughness ?? 0.8)),
        },
        doubleSided: o.material.side === THREE.DoubleSide,
      });
    }

    const posBv = appendBufferView(posArr, 34962);
    const normBv = appendBufferView(normArr, 34962);
    const uvBv = appendBufferView(uvArr, 34962);

    const posAcc = accessors.length;
    accessors.push({ bufferView: posBv, componentType: 5126, count, type: "VEC3", min: minP, max: maxP });
    const normAcc = accessors.length;
    accessors.push({ bufferView: normBv, componentType: 5126, count, type: "VEC3" });
    const uvAcc = accessors.length;
    accessors.push({ bufferView: uvBv, componentType: 5126, count, type: "VEC2" });

    primitives.push({
      attributes: {
        POSITION: posAcc,
        NORMAL: normAcc,
        TEXCOORD_0: uvAcc,
      },
      material: matIdx,
      mode: 4,
    });
    exportedMeshes++;
    exportedTris += Math.floor(count / 3);
  });

  // Pad binary chunk to 4-byte boundary
  const binPad = (4 - (binOffset % 4)) % 4;
  if (binPad > 0) {
    binChunks.push(new Uint8Array(binPad));
    binOffset += binPad;
  }

  const gltf = {
    asset: { version: "2.0", generator: "FirstSnowValley-CabinBakeProxy" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "CabinStaticGI", mesh: 0 }],
    meshes: [{ name: "CabinStaticGIMesh", primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binOffset }],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const jsonLen = jsonBytes.length + jsonPad;
  const totalLen = 12 + 8 + jsonLen + 8 + binOffset;

  const glb = new Uint8Array(totalLen);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546C67, true); // 'glTF'
  dv.setUint32(4, 2, true);          // version 2
  dv.setUint32(8, totalLen, true);

  // JSON chunk
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4E4F534A, true); // 'JSON'
  glb.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) glb[20 + jsonBytes.length + i] = 0x20;

  // BIN chunk
  const binHeaderPos = 20 + jsonLen;
  dv.setUint32(binHeaderPos, binOffset, true);
  dv.setUint32(binHeaderPos + 4, 0x004E4942, true); // 'BIN\0'
  let writePos = binHeaderPos + 8;
  for (const chunk of binChunks) {
    glb.set(chunk, writePos);
    writePos += chunk.byteLength;
  }

  const vec3Arr = (v, fb) => (v ? [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)] : fb);
  const lightsMeta = {
    schema: "cabin-bake-lights-v1",
    exportedMeshes,
    exportedTris,
    room: { W: 5.84, D: 4.40, EAVE_H: 2.48, RIDGE_H: 3.46 },
    anchors: {
      fire: vec3Arr(anchors.fire, [-0.52, 0.46, -1.30]),
      chandelier: vec3Arr(anchors.chandelier, [0.05, 2.68, 0.12]),
      backWindow: { pos: [1.70, 1.58, -2.08], target: [-0.15, 0.28, 0.75], size: [1.46, 1.32] },
      frontWinL: { pos: [-2.05, 1.50, 2.08], target: [-1.10, 0.90, 0.20], size: [0.88, 1.10] },
      frontWinR: { pos: [2.05, 1.50, 2.08], target: [1.10, 0.90, 0.20], size: [0.88, 1.10] },
      sideWinR: { pos: [2.80, 1.50, 0.35], target: [0.20, 0.85, 0.35], size: [0.88, 1.10] },
    },
  };

  return { glb, lightsMeta };
}
