import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';

/**
 * 写实北欧山谷环境资产加载器（Hyper3D Gen-2.5-High + Blender 多档 LOD Cycles PBR 套件）
 * - 支持在线 HTTP 懒加载与离线单文件 window.__ENV_GLB_ASSETS 零 CORS 内联解析
 * - 统一提取 LOD0/LOD1/LOD2 几何体与共享 Albedo/Normal/ORM 贴图，供全谷 InstancedMesh 直接消费
 */

const ENV_BASE = './assets/models/env';
const ENV_VER = '20261217f';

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
  const fallbackAlb = makeSolidTex(200, 210, 215, 255, true);
  const fallbackNrm = makeSolidTex(128, 128, 255, 255, false);
  const fallbackOrm = makeSolidTex(255, 224, 0, 255, false);

  async function loadOne(id, lodNames) {
    try {
      let gltf = null;
      if (inlineMap && inlineMap[id]) {
        const buf = base64ToArrayBuffer(inlineMap[id]);
        gltf = await loader.parseAsync(buf, '');
      } else {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
        try {
          const resp = await fetch(`${ENV_BASE}/${id}.glb?v=${ENV_VER}`, ctrl ? { signal: ctrl.signal } : undefined);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const buf = await resp.arrayBuffer();
          gltf = await loader.parseAsync(buf, '');
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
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
        const geo = obj.geometry.clone();
        // 应用节点自身变换（glTF 导出通常已 apply，保险起见处理旋转缩放）
        obj.updateMatrixWorld(true);
        if (!obj.matrixWorld.equals(new THREE.Matrix4())) {
          geo.applyMatrix4(obj.matrixWorld);
        }
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!geo.attributes.uv) {
          geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        }
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        const upper = (obj.name || '').toUpperCase();
        for (const ln of lodNames) {
          if (upper.includes(ln.toUpperCase())) {
            foundGeos[ln] = geo;
          }
        }
        if (!foundGeos._first) foundGeos._first = geo;
      });

      const configureTex = (tex, isColor) => {
        if (!tex) return;
        // ShaderMaterial 内自己做 sRGB->Linear 近似，避免部分 WebGL 驱动重复解码
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
      };
      configureTex(map, true);
      configureTex(normalMap, false);
      configureTex(ormMap, false);

      const lods = lodNames.map((ln) => foundGeos[ln] || foundGeos._first).filter(Boolean);
      if (!lods.length) return null;
      const bb = lods[0].boundingBox;
      const height = bb ? Math.max(0.5, bb.max.y - bb.min.y) : 7.5;
      return {
        id,
        lods,
        map: map || fallbackAlb,
        normalMap: normalMap || fallbackNrm,
        ormMap: ormMap || fallbackOrm,
        height,
        tris: lods.map((g) => (g.index ? Math.round(g.index.count / 3) : Math.round((g.attributes.position?.count || 0) / 3))),
      };
    } catch (err) {
      console.warn(`[env-realistic-kit] skip ${id}:`, err?.message || err);
      return null;
    }
  }

  const [spruceTall, firBroad, snowBoulder, shoreDriftwood] = await Promise.all([
    loadOne('nordic_spruce_tall', ['LOD0', 'LOD1', 'LOD2']),
    loadOne('nordic_fir_broad', ['LOD0', 'LOD1', 'LOD2']),
    loadOne('nordic_snow_boulder', ['LOD0', 'LOD1']),
    loadOne('nordic_shore_driftwood', ['LOD0', 'LOD1']),
  ]);

  return {
    spruceTall,
    firBroad,
    snowBoulder,
    shoreDriftwood,
    loadedCount: [spruceTall, firBroad, snowBoulder, shoreDriftwood].filter(Boolean).length,
  };
}
