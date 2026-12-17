/**
 * 《边角账》手绘纸艺透明切图加载器 + 柔光光晕贴花工具
 * - 切图经 papercraft/scripts/extract_cutouts.py 去底并压成透明 WebP（总贴图预算 textures + cutouts <= 2.0 MB）
 * - 光晕贴花工具对齐原 8.5 分立体书 snow-valley-papercraft/paper-world-core.js（不修改原目录）
 * - 当 cutouts/manifest.json ready=false 时返回空集合，各页自动回退至程序化厚卡纸剪影（0 报错、0 404）
 */

import * as THREE from '../vendor/three.module.min.js';
import { imageCard } from './lib/paperkit-3d.js';

let sharedGlowTex = null;
export function getGlowTexture() {
  if (sharedGlowTex) return sharedGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
  g.addColorStop(0.32, 'rgba(255, 196, 108, 0.48)');
  g.addColorStop(0.68, 'rgba(255, 166, 76, 0.14)');
  g.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedGlowTex = new THREE.CanvasTexture(c);
  sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedGlowTex;
}

/** 构造克制温润的暖光/冷光柔光光晕 Sprite */
export function makeSoftGlowHalo(size = 1.6, color = 0xffcf7a, opacity = 0.48) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

/** 构造贴地柔光贴花（台灯/窗棂/提灯在纸面落下的温润暖影） */
export function makeGroundWarmDecal(size = 2.8, color = 0xffc672, opacity = 0.22) {
  const mat = new THREE.MeshBasicMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  return m;
}

function loadImg(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}

/** 懒加载 ./cutouts/manifest.json 与全部透明 WebP 切图 */
export async function loadLedgerCutouts() {
  const map = new Map();
  let manifest = { ready: false, items: {}, totalKB: 0 };
  try {
    const res = await fetch('./cutouts/manifest.json', { cache: 'no-cache' });
    if (res.ok) {
      manifest = await res.json();
    }
  } catch (_) {
    // 离线 file:// 或未生成切图时静默回退
  }

  if (manifest && manifest.ready && manifest.items) {
    const entries = Object.entries(manifest.items);
    await Promise.all(
      entries.map(async ([key, meta]) => {
        const file = typeof meta === 'string' ? meta : meta?.file;
        if (!file) return;
        const im = await loadImg(`./cutouts/${file}`);
        if (im) map.set(key, { img: im, meta });
      })
    );
  }

  return {
    ready: map.size > 0,
    count: map.size,
    manifest,
    has: (k) => map.has(k),
    get: (k) => map.get(k)?.img || null,
    getAspect: (k) => {
      const e = map.get(k);
      if (!e) return 1;
      const sw = e.img.naturalWidth || e.img.width || 1;
      const sh = e.img.naturalHeight || e.img.height || 1;
      return sw / sh;
    },
  };
}

/**
 * 用 paperkit-3d.js 的 imageCard() 构建带真实卡纸厚度、纸纤维、暗褐切边与牛皮纸背面的精绘立片。
 * 若切图尚未放入 cutouts/，返回 null 以便调用方无缝回退到程序化剪影。
 */
export function makeLedgerImageCard(cutouts, key, {
  height = 2.0,
  paper = null,
  thickness = 0.06,
  back = 'kraft',
  alphaTest = 0.42,
  flipX = false,
  contact = 0.16,
  tooth = 0.32,
  rim = 0,
  maxPx = 768,
  tint = null,
  emissive = null,
  emissiveIntensity = 0,
  opacity = 1.0,
  transparent = false,
  depthWrite = true,
  castShadow = true,
  receiveShadow = true,
} = {}) {
  const img = cutouts?.get?.(key);
  if (!img) return null;

  const card = imageCard(img, {
    height,
    paper,
    thickness,
    back,
    alphaTest: transparent ? 0.04 : alphaTest,
    flipX,
    contact,
    tooth,
    maxPx,
    rim,
  });

  if (tint || emissive || transparent || opacity < 0.999 || !castShadow || !receiveShadow) {
    card.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = castShadow;
      o.receiveShadow = receiveShadow;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m, mi) => {
        if (!m) return;
        if (tint && mi === 0) m.color?.multiply?.(new THREE.Color(tint));
        if (emissive && mi === 0 && m.emissive) {
          m.emissive.set(emissive);
          m.emissiveIntensity = emissiveIntensity;
        }
        if (transparent || opacity < 0.999) {
          m.transparent = true;
          m.opacity = opacity;
          m.depthWrite = depthWrite;
          m.needsUpdate = true;
        }
      });
    });
  }

  return card;
}
