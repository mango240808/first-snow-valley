import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';

/**
 * 写实北欧山谷 3A 环境资产加载器：
 * - 双部件 3A 真松针插片树（实心扫描树皮 Trunk + Alpha Cutout 弯曲松针卡片 Foliage，每档 3 级 LOD）
 * - 河心圣诞树 3A 实体真松针树芯（island_christmas_pine.glb）
 * - 覆雪花岗岩巨石 & 河岸覆雪枯木冻石（单部件多档 LOD）
 * - 100% 兼容在线 HTTP 懒加载与离线单文件 window.__ENV_GLB_ASSETS 内联零 CORS 解析
 */

const ENV_BASE = './assets/models/env';
const ENV_VER = '20261225r53b2';

function makeSolidTex(r, g, b, a = 255, isSRGB = false) {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function base64ToArrayBuffer(b64) {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function loadEnvRealisticKit({ renderer = null, timeoutMs = 12000 } = {}) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loader = new GLTFLoader();
  if (MeshoptDecoder?.ready) await MeshoptDecoder.ready;
  loader.setMeshoptDecoder(MeshoptDecoder);

  const inlineMap = typeof window !== 'undefined' ? window.__ENV_GLB_ASSETS : null;
  const inlineTexMap = typeof window !== 'undefined' ? window.__ENV_TEX_ASSETS : null;
  const texLoader = new THREE.TextureLoader();
  const fallbackAlb = makeSolidTex(200, 210, 215, 255, true);
  const fallbackNrm = makeSolidTex(128, 128, 255, 255, false);
  const fallbackOrm = makeSolidTex(255, 224, 0, 255, false);

  const configureTex = (tex, repeat = false, forStandardMat = false) => {
    if (!tex) return;
    tex.colorSpace = forStandardMat ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
  };

  async function loadSharedTex(key, repeat = false) {
    const src = (inlineTexMap && inlineTexMap[key])
      ? inlineTexMap[key]
      : `${ENV_BASE}/${key}.webp?v=${ENV_VER}`;
    try {
      const tex = await new Promise((resolve, reject) => {
        texLoader.load(src, resolve, undefined, reject);
      });
      configureTex(tex, repeat, false);
      return tex;
    } catch (err) {
      console.warn(`[env-realistic-kit] skip shared tex ${key}:`, err?.message || err);
      return null;
    }
  }

  // Round 53 Batch 2: 并行加载四款主力树共享的 2048² 高模实体针叶图集与 1024² 树皮纹理包（彻底去重零冗余）
  const sharedV5Promise = Promise.all([
    loadSharedTex('conifer_v5_albedo', false),
    loadSharedTex('conifer_v5_normal', false),
    loadSharedTex('conifer_v5_orm', false),
    loadSharedTex('bark_v5_albedo', true),
    loadSharedTex('bark_v5_normal', true),
    loadSharedTex('bark_v5_orm', true),
  ]).then(([fAlb, fNrm, fOrm, bAlb, bNrm, bOrm]) => ({
    ready: !!(fAlb && fNrm && bAlb),
    foliage: {
      map: fAlb || fallbackAlb,
      normalMap: fNrm || fallbackNrm,
      ormMap: fOrm || fallbackOrm,
    },
    trunk: {
      map: bAlb || fallbackAlb,
      normalMap: bNrm || fallbackNrm,
      ormMap: bOrm || fallbackOrm,
    },
  }));

  async function fetchGltf(id) {
    if (inlineMap && inlineMap[id]) {
      const buf = base64ToArrayBuffer(inlineMap[id]);
      return loader.parseAsync(buf, '');
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(`${ENV_BASE}/${id}.glb?v=${ENV_VER}`, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = await resp.arrayBuffer();
      return loader.parseAsync(buf, '');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function extractGeo(obj) {
    const geo = obj.geometry.clone();
    obj.updateMatrixWorld(true);
    if (!obj.matrixWorld.equals(new THREE.Matrix4())) {
      geo.applyMatrix4(obj.matrixWorld);
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }
    // Round 53: 保留 glTF 导出的真实 MikkTSpace TANGENT（若无则安全补 0 占位避免 shader attribute 缺省）
    const vCount = geo.attributes.position.count;
    let hasTangent = !!(geo.attributes.tangent && geo.attributes.tangent.count === vCount);
    if (!hasTangent) {
      geo.setAttribute('tangent', new THREE.BufferAttribute(new Float32Array(vCount * 4), 4));
    }
    // 统一提取/归一化 v4/v5 顶点色属性 aV4Attr (R=内腔与雪下自阴影AO, G=枝梢风摆微颤, B=微霜/薄雪SSS权重)
    const v4Arr = new Float32Array(vCount * 3);
    const colAttr = geo.attributes.color;
    let hasV4Color = false;
    if (colAttr && colAttr.count === vCount) {
      hasV4Color = true;
      const denom = colAttr.normalized
        ? (colAttr.array instanceof Uint16Array ? 65535 : (colAttr.array instanceof Uint8Array ? 255 : 1))
        : 1;
      for (let i = 0; i < vCount; i++) {
        // Blender BYTE_COLOR 导出 glTF 时经过 sRGB->Linear 转换，这里还原回 0..1 原始权重
        const r = Math.min(1, Math.max(0, colAttr.getX(i) / denom));
        const g = Math.min(1, Math.max(0, colAttr.getY(i) / denom));
        const b = Math.min(1, Math.max(0, colAttr.getZ(i) / denom));
        v4Arr[i * 3]     = Math.pow(r, 1 / 2.2);
        v4Arr[i * 3 + 1] = Math.pow(g, 1 / 2.2);
        v4Arr[i * 3 + 2] = Math.pow(b, 1 / 2.2);
      }
    } else {
      for (let i = 0; i < vCount; i++) {
        v4Arr[i * 3] = 1.0;
        v4Arr[i * 3 + 1] = 0.35;
        v4Arr[i * 3 + 2] = 1.0;
      }
    }
    geo.setAttribute('aV4Attr', new THREE.BufferAttribute(v4Arr, 3));
    geo.userData = { ...(geo.userData || {}), hasV4VertexColor: hasV4Color, hasTangent };
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  function countGeoTris(g) {
    if (!g) return 0;
    return g.index ? Math.round(g.index.count / 3) : Math.round((g.attributes.position?.count || 0) / 3);
  }

  /**
   * 针对远景树冠 LOD2_Foliage（1 个 84 面实心冷杉锥芯 + ~160 张独立 2 面松针插片）做运行时连通分量抽稀：
   * - 100% 保留实心锥芯，杜绝远山树木变透明/穿帮
   * - 按 keepCardRatio 均匀保留外围插片，并将保留卡片绕各自质心外扩 expandScale 倍以保丰满轮廓
   * - 紧凑重索引释放无用顶点，单棵远景树面数由 ~500 直降至 ~170（LOD2）/ ~100（LOD3）
   */
  function buildLightweightFarFoliage(srcGeo, keepCardRatio = 0.26, expandScale = 1.38) {
    if (!srcGeo || !srcGeo.attributes?.position) return srcGeo;
    const posAttr = srcGeo.attributes.position;
    const nrmAttr = srcGeo.attributes.normal;
    const uvAttr = srcGeo.attributes.uv;
    const v4Attr = srcGeo.attributes.aV4Attr;
    const idxAttr = srcGeo.index;
    const vCount = posAttr.count;
    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vCount / 3);
    if (triCount <= 120) return srcGeo;

    const getIdx = (k) => (idxAttr ? idxAttr.getX(k) : k);
    const parent = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) parent[i] = i;
    const find = (x) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const union = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    for (let t = 0; t < triCount; t++) {
      const a = getIdx(t * 3);
      const b = getIdx(t * 3 + 1);
      const c = getIdx(t * 3 + 2);
      union(a, b);
      union(b, c);
    }

    const compTris = new Map();
    for (let t = 0; t < triCount; t++) {
      const r = find(getIdx(t * 3));
      let arr = compTris.get(r);
      if (!arr) { arr = []; compTris.set(r, arr); }
      arr.push(t);
    }

    const coreComps = [];
    const cardComps = [];
    for (const tris of compTris.values()) {
      if (tris.length > 4) {
        coreComps.push(tris);
      } else {
        // 计算卡片质心用于按高度有序抽稀 & 外扩
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        const vSet = new Set();
        for (let i = 0; i < tris.length; i++) {
          const t = tris[i];
          for (let k = 0; k < 3; k++) {
            const vi = getIdx(t * 3 + k);
            if (!vSet.has(vi)) {
              vSet.add(vi);
              sx += posAttr.getX(vi);
              sy += posAttr.getY(vi);
              sz += posAttr.getZ(vi);
              cnt++;
            }
          }
        }
        cardComps.push({
          tris,
          verts: vSet,
          cx: sx / Math.max(1, cnt),
          cy: sy / Math.max(1, cnt),
          cz: sz / Math.max(1, cnt),
        });
      }
    }

    // 按高度排序后均匀步长抽稀，确保树顶到树底分布均匀
    cardComps.sort((a, b) => a.cy - b.cy);
    const keepCards = [];
    if (keepCardRatio > 0 && cardComps.length > 0) {
      const targetCards = Math.max(6, Math.round(cardComps.length * keepCardRatio));
      const step = cardComps.length / targetCards;
      for (let i = 0; i < targetCards; i++) {
        const pick = cardComps[Math.min(cardComps.length - 1, Math.floor((i + 0.5) * step))];
        keepCards.push(pick);
      }
    }

    const keptTris = [];
    const vertExpandCenter = new Map();
    for (const tris of coreComps) {
      for (let i = 0; i < tris.length; i++) keptTris.push(tris[i]);
    }
    for (const card of keepCards) {
      for (let i = 0; i < card.tris.length; i++) keptTris.push(card.tris[i]);
      if (expandScale > 1.001) {
        for (const vi of card.verts) {
          vertExpandCenter.set(vi, card);
        }
      }
    }

    const remap = new Int32Array(vCount).fill(-1);
    const newPos = [];
    const newNrm = [];
    const newUv = [];
    const newV4 = [];
    const newIdx = [];
    let nextV = 0;

    for (let i = 0; i < keptTris.length; i++) {
      const t = keptTris[i];
      for (let k = 0; k < 3; k++) {
        const oldV = getIdx(t * 3 + k);
        let nv = remap[oldV];
        if (nv === -1) {
          nv = nextV++;
          remap[oldV] = nv;
          let px = posAttr.getX(oldV);
          let py = posAttr.getY(oldV);
          let pz = posAttr.getZ(oldV);
          const card = vertExpandCenter.get(oldV);
          if (card) {
            px = card.cx + (px - card.cx) * expandScale;
            py = card.cy + (py - card.cy) * expandScale;
            pz = card.cz + (pz - card.cz) * expandScale;
          }
          newPos.push(px, py, pz);
          if (nrmAttr) {
            newNrm.push(nrmAttr.getX(oldV), nrmAttr.getY(oldV), nrmAttr.getZ(oldV));
          } else {
            newNrm.push(0, 1, 0);
          }
          if (uvAttr) {
            newUv.push(uvAttr.getX(oldV), uvAttr.getY(oldV));
          } else {
            newUv.push(0, 0);
          }
          if (v4Attr) {
            newV4.push(v4Attr.getX(oldV), v4Attr.getY(oldV), v4Attr.getZ(oldV));
          } else {
            newV4.push(1.0, 0.35, 1.0);
          }
        }
        newIdx.push(nv);
      }
    }

    // 针对 v4 远山树（LOD2/LOD3）：补 3 片纵向 60° 星形交叉锥形剪影面（仅 +6 tris），消除远山水平横杠断层！
    if (srcGeo.userData?.hasV4VertexColor && srcGeo.boundingBox) {
      const bb = srcGeo.boundingBox;
      const y0 = Math.max(0.95, bb.min.y + 0.12);
      const y1 = bb.max.y;
      const rBase = Math.max(1.2, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.42);
      // 映射到 Q1（云杉覆雪枝）纵向饱满区域
      const u0 = 0.53, u1 = 0.97, v0 = 0.53, v1 = 0.97;
      for (let b = 0; b < 3; b++) {
        const ang = (b / 3) * Math.PI + 0.25;
        const dx = Math.cos(ang), dz = Math.sin(ang);
        const nx = -dz * 0.65, ny = 0.76, nz = dx * 0.65;
        const base = nextV;
        const verts = [
          [-dx * rBase,        y0, -dz * rBase,        u0, v0, 0.48],
          [ dx * rBase,        y0,  dz * rBase,        u1, v0, 0.48],
          [ dx * rBase * 0.26, y1,  dz * rBase * 0.26, u1, v1, 0.96],
          [-dx * rBase * 0.26, y1, -dz * rBase * 0.26, u0, v1, 0.96],
        ];
        for (const [vx, vy, vz, uu, vv, aoV] of verts) {
          newPos.push(vx, vy, vz);
          newNrm.push(nx, ny, nz);
          newUv.push(uu, vv);
          newV4.push(aoV, 0.45, 0.85);
          nextV++;
        }
        newIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(newNrm, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
    out.setAttribute('aV4Attr', new THREE.Float32BufferAttribute(newV4, 3));
    out.userData = { ...(srcGeo.userData || {}) };
    out.setIndex(new THREE.BufferAttribute(nextV < 65535 ? new Uint16Array(newIdx) : new Uint32Array(newIdx), 1));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  async function loadDualTree(id, lodNames) {
    try {
      const [gltf, sharedV5] = await Promise.all([fetchGltf(id), sharedV5Promise]);
      const scene = gltf?.scene;
      if (!scene) return null;

      const trunkGeos = {};
      const foliageGeos = {};
      const snowGeos = {};
      let trunkMats = { map: null, normalMap: null, ormMap: null };
      let foliageMats = { map: null, normalMap: null, ormMap: null };

      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const nameU = (obj.name || '').toUpperCase();
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const matName = m?.name || '';
        const isSnowCap = nameU.includes('SNOWCAP') || /snowcap/i.test(matName);
        const isFoliage = !isSnowCap && (nameU.includes('FOLIAGE') || /foliage|needle|bough|card/i.test(matName));
        const bucket = isSnowCap ? snowGeos : (isFoliage ? foliageGeos : trunkGeos);
        const mSlot = isFoliage ? foliageMats : trunkMats;
        if (m && !isSnowCap) {
          if (!mSlot.map && m.map) mSlot.map = m.map;
          if (!mSlot.normalMap && m.normalMap) mSlot.normalMap = m.normalMap;
          if (!mSlot.ormMap && (m.roughnessMap || m.aoMap)) mSlot.ormMap = m.roughnessMap || m.aoMap;
        }
        const geo = extractGeo(obj);
        for (const ln of lodNames) {
          if (nameU.includes(ln.toUpperCase())) bucket[ln] = geo;
        }
        if (!bucket._first) bucket._first = geo;
      });

      configureTex(trunkMats.map, true, false);
      configureTex(trunkMats.normalMap, true, false);
      configureTex(trunkMats.ormMap, true, false);
      configureTex(foliageMats.map, false, false);
      configureTex(foliageMats.normalMap, false, false);
      configureTex(foliageMats.ormMap, false, false);

      const rawTrunkLods = lodNames.map((ln) => trunkGeos[ln] || trunkGeos._first).filter(Boolean);
      const rawFoliageLods = lodNames.map((ln) => foliageGeos[ln] || foliageGeos._first).filter(Boolean);
      const rawSnowLods = lodNames.map((ln) => snowGeos[ln] || snowGeos._first).filter(Boolean);
      if (!rawFoliageLods.length) return null;

      const isV5ThreePartTree = rawSnowLods.length > 0 && sharedV5?.ready;
      const hasV4Meta = !!(rawFoliageLods[0]?.userData?.hasV4VertexColor);

      let foliageLods, trunkLods, snowLods, cinematicFoliageLods, cinematicTrunkLods, cinematicSnowLods;
      if (isV5ThreePartTree) {
        // Round 53 v5 3 部件树：Blender 已按「保剪影减内部」导出精炼 LOD0/LOD1/LOD2，远山 LOD3 直接复用轻量化 LOD2 且省去细树干
        const f0 = rawFoliageLods[0];
        const f1 = rawFoliageLods[Math.min(1, rawFoliageLods.length - 1)];
        const f2 = rawFoliageLods[Math.min(2, rawFoliageLods.length - 1)];
        const t0 = rawTrunkLods[0] || null;
        const t1 = rawTrunkLods[Math.min(1, rawTrunkLods.length - 1)] || null;
        const t2 = rawTrunkLods[Math.min(2, rawTrunkLods.length - 1)] || null;
        const s0 = rawSnowLods[0] || null;
        const s1 = rawSnowLods[Math.min(1, rawSnowLods.length - 1)] || null;
        const s2 = rawSnowLods[Math.min(2, rawSnowLods.length - 1)] || null;

        foliageLods = [f0, f1, f2, f2];
        trunkLods = [t0, t1, t2, null];
        // Round 54: 560m+ 远山 LOD3 树冠在屏上仅数像素，省去独立 SnowCap Draw Call 与片元采样（由 envTreeFrag 远山雾凇统一呈现）
        snowLods = [s0, s1, s2, null];
        cinematicFoliageLods = [f0, f1, f2, f2];
        cinematicTrunkLods = [t0, t1, t2, t2];
        cinematicSnowLods = [s0, s1, s2, null];
      } else {
        const baseFarGeo = rawFoliageLods[Math.min(2, rawFoliageLods.length - 1)];
        const farLod2 = hasV4Meta
          ? buildLightweightFarFoliage(baseFarGeo, 0.68, 1.18)
          : buildLightweightFarFoliage(baseFarGeo, 0.25, 1.38);
        const farLod3 = hasV4Meta
          ? buildLightweightFarFoliage(baseFarGeo, 0.50, 1.30)
          : buildLightweightFarFoliage(baseFarGeo, 0.055, 1.46);
        foliageLods = [
          rawFoliageLods[0],
          rawFoliageLods[Math.min(1, rawFoliageLods.length - 1)],
          farLod2,
          farLod3,
        ];
        trunkLods = [
          rawTrunkLods[0] || null,
          rawTrunkLods[Math.min(1, rawTrunkLods.length - 1)] || null,
          hasV4Meta ? (rawTrunkLods[Math.min(2, rawTrunkLods.length - 1)] || null) : null,
          null,
        ];
        snowLods = [null, null, null, null];
        cinematicFoliageLods = [
          rawFoliageLods[0],
          rawFoliageLods[Math.min(1, rawFoliageLods.length - 1)],
          baseFarGeo,
          buildLightweightFarFoliage(baseFarGeo, hasV4Meta ? 0.65 : 0.55, 1.22),
        ];
        cinematicTrunkLods = [
          rawTrunkLods[0] || null,
          rawTrunkLods[Math.min(1, rawTrunkLods.length - 1)] || null,
          rawTrunkLods[Math.min(2, rawTrunkLods.length - 1)] || rawTrunkLods[rawTrunkLods.length - 1] || null,
          rawTrunkLods[Math.min(2, rawTrunkLods.length - 1)] || rawTrunkLods[rawTrunkLods.length - 1] || null,
        ];
        cinematicSnowLods = [null, null, null, null];
      }

      const bb = new THREE.Box3();
      if (trunkLods[0]?.boundingBox) bb.union(trunkLods[0].boundingBox);
      if (foliageLods[0]?.boundingBox) bb.union(foliageLods[0].boundingBox);
      if (snowLods[0]?.boundingBox) bb.union(snowLods[0].boundingBox);
      const height = Math.max(1.0, bb.max.y - bb.min.y);

      const finalTrunkPack = isV5ThreePartTree
        ? sharedV5.trunk
        : {
          map: trunkMats.map || fallbackAlb,
          normalMap: trunkMats.normalMap || fallbackNrm,
          ormMap: trunkMats.ormMap || fallbackOrm,
        };
      const finalFoliagePack = isV5ThreePartTree
        ? sharedV5.foliage
        : {
          map: foliageMats.map || fallbackAlb,
          normalMap: foliageMats.normalMap || fallbackNrm,
          ormMap: foliageMats.ormMap || fallbackOrm,
        };

      return {
        id,
        isDualPartTree: true,
        isV5ThreePartTree,
        hasV4Meta,
        height,
        lods: foliageLods,
        trunkLods,
        foliageLods,
        snowLods,
        cinematicTrunkLods,
        cinematicFoliageLods,
        cinematicSnowLods,
        trunk: finalTrunkPack,
        foliage: finalFoliagePack,
        map: finalFoliagePack.map,
        normalMap: finalFoliagePack.normalMap,
        ormMap: finalFoliagePack.ormMap,
        tris: foliageLods.map((fg, idx) => countGeoTris(trunkLods[idx]) + countGeoTris(fg) + countGeoTris(snowLods[idx])),
      };
    } catch (err) {
      console.warn(`[env-realistic-kit] skip dual tree ${id}:`, err?.message || err);
      return null;
    }
  }

  async function loadIslandPineRoot(id) {
    try {
      const gltf = await fetchGltf(id);
      const scene = gltf?.scene;
      if (!scene) return null;
      let tris = 0;
      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        tris += countGeoTris(obj.geometry);
        obj.geometry.computeBoundingBox();
        obj.geometry.computeBoundingSphere();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const isFoliage = /foliage|card|needle/i.test((obj.name || '') + ' ' + (m.name || ''));
          if (m.map) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.anisotropy = maxAniso;
            m.map.wrapS = m.map.wrapT = isFoliage ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
            m.map.needsUpdate = true;
          }
          for (const t of [m.normalMap, m.roughnessMap, m.aoMap]) {
            if (!t) continue;
            t.colorSpace = THREE.NoColorSpace;
            t.anisotropy = maxAniso;
            t.wrapS = t.wrapT = isFoliage ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
            t.needsUpdate = true;
          }
          if (isFoliage) {
            m.alphaTest = 0.26;
            m.transparent = false;
            m.side = THREE.DoubleSide;
            m.roughness = 0.72;
            m.envMapIntensity = 0.52;
            // 柔和暖绿自发光衬托河心树灯晕（绝不死黑）
            m.emissive = new THREE.Color(0x0b2214);
            m.emissiveIntensity = 0.36;
          } else {
            m.roughness = 0.90;
            m.envMapIntensity = 0.38;
          }
          m.needsUpdate = true;
        }
        obj.castShadow = false;
        obj.receiveShadow = true;
      });
      return { id, root: scene, tris };
    } catch (err) {
      console.warn(`[env-realistic-kit] skip island pine ${id}:`, err?.message || err);
      return null;
    }
  }

  async function loadSingleProp(id, lodNames, { isFoliageCard = false } = {}) {
    try {
      const gltf = await fetchGltf(id);
      const scene = gltf?.scene;
      if (!scene) return null;

      let map = null;
      let normalMap = null;
      let ormMap = null;
      const foundGeos = {};

      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (m) {
          if (!map && m.map) map = m.map;
          if (!normalMap && m.normalMap) normalMap = m.normalMap;
          if (!ormMap && (m.roughnessMap || m.aoMap)) ormMap = m.roughnessMap || m.aoMap;
        }
        const geo = extractGeo(obj);
        const upper = (obj.name || '').toUpperCase();
        for (const ln of lodNames) {
          if (upper.includes(ln.toUpperCase())) foundGeos[ln] = geo;
        }
        if (!foundGeos._first) foundGeos._first = geo;
      });

      configureTex(map, false, false);
      configureTex(normalMap, false, false);
      configureTex(ormMap, false, false);

      const lods = lodNames.map((ln) => foundGeos[ln] || foundGeos._first).filter(Boolean);
      if (!lods.length) return null;
      const bb = lods[0].boundingBox;
      const height = bb ? Math.max(0.25, bb.max.y - bb.min.y) : 1.5;
      return {
        id,
        isFoliageCard,
        lods,
        map: map || fallbackAlb,
        normalMap: normalMap || fallbackNrm,
        ormMap: ormMap || fallbackOrm,
        height,
        tris: lods.map(countGeoTris),
      };
    } catch (err) {
      console.warn(`[env-realistic-kit] skip ${id}:`, err?.message || err);
      return null;
    }
  }

  const [
    spruceTall,
    firBroad,
    spruceAncient,
    snowBoulder,
    shoreDriftwood,
    saplingLean,
    snowShrub,
    fallenBranch,
    winterTuft,
  ] = await Promise.all([
    loadDualTree('nordic_spruce_tall', ['LOD0', 'LOD1', 'LOD2']),
    loadDualTree('nordic_fir_broad', ['LOD0', 'LOD1', 'LOD2']),
    loadDualTree('nordic_spruce_ancient', ['LOD0', 'LOD1', 'LOD2']),
    loadSingleProp('nordic_snow_boulder', ['LOD0', 'LOD1']),
    loadSingleProp('nordic_shore_driftwood', ['LOD0', 'LOD1']),
    loadDualTree('nordic_sapling_lean', ['LOD0', 'LOD1', 'LOD2']),
    loadSingleProp('nordic_snow_shrub', ['LOD0', 'LOD1', 'LOD2'], { isFoliageCard: true }),
    loadSingleProp('nordic_fallen_branch', ['LOD0', 'LOD1']),
    loadSingleProp('nordic_winter_tuft', ['LOD0', 'LOD1'], { isFoliageCard: true }),
  ]);

  const allLoaded = [
    spruceTall, firBroad, spruceAncient, snowBoulder, shoreDriftwood,
    saplingLean, snowShrub, fallenBranch, winterTuft,
  ];
  return {
    spruceTall,
    firBroad,
    spruceAncient,
    islandChristmasPine: null,
    snowBoulder,
    shoreDriftwood,
    saplingLean,
    snowShrub,
    fallenBranch,
    winterTuft,
    v5TreesReady: !!(spruceTall?.isV5ThreePartTree && firBroad?.isV5ThreePartTree),
    loadedCount: allLoaded.filter(Boolean).length,
  };
}
