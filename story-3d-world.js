import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';
import { STORY_YEARS } from './story-immersion-data.js?v=20261217p';
import { createSkyPageCurlSystem, easePageTurn } from './sky-page-curl.js?v=20261218r17';
import { createCloudDentVeil } from './cloud-dent-veil.js?v=20261218r17';

/**
 * 《圣诞书 · 致一夜后的你》3D 延迟加载运行时模块（零首屏加载开销）
 * - 分包延迟加载：story_core.glb / story_hand.glb / story_room.glb / story_props.glb
 * - 纸边世界组：远山折痕（polygonOffset 防 z-fighting）、桥尽头微翘页边、天空撕纸裂缝、提灯纸纹贴花
 * - 莉娜之手（16 骨 + 3 形态键 + 6 动作 + 5 档老化）与埃利亚斯年轻第一人称手
 * - 五年山谷老化联动（雪人围巾褪色、猫体型/步速、渐变针织袜、纸屑粒子与翻页风暴）
 * - 独立轻量书外房间 3D 尾声视口（story_room.glb + 唯一暖光台灯 + 窗外真雪融化）
 */

const BUNDLE_BASE = './assets/models/story';

function makeLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function createPaperGrainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // 柔和径向纸纤维 + 印刷微网点
  const rad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  rad.addColorStop(0, 'rgba(246, 236, 214, 0.58)');
  rad.addColorStop(0.55, 'rgba(238, 224, 196, 0.28)');
  rad.addColorStop(1, 'rgba(238, 224, 196, 0.0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(130, 102, 68, 0.22)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 180; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 220 + 18;
    const py = Math.abs(y) * 220 + 18;
    const ang = (i % 12) * 0.52;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * 14, py + Math.sin(ang) * 14);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(120, 94, 62, 0.16)';
  for (let y = 24; y < 232; y += 10) {
    for (let x = 24; x < 232; x += 10) {
      if (Math.hypot(x - 128, y - 128) < 108) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── 柔和暖金菱形星标纹理（用于 5 处关键剧情点远景轻引导，零外部资源依赖）──
function createStarBeaconTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // 外层极柔和暖金漫射光晕
  const halo = ctx.createRadialGradient(64, 64, 3, 64, 64, 58);
  halo.addColorStop(0.0, 'rgba(255, 245, 214, 0.92)');
  halo.addColorStop(0.22, 'rgba(244, 206, 132, 0.44)');
  halo.addColorStop(0.55, 'rgba(232, 184, 102, 0.12)');
  halo.addColorStop(1.0, 'rgba(232, 184, 102, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // 精致四角星芒（内凹细金菱星）
  ctx.save();
  ctx.translate(64, 64);
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(3.5, -3.5, 34, 0);
  ctx.quadraticCurveTo(3.5, 3.5, 0, 34);
  ctx.quadraticCurveTo(-3.5, 3.5, -34, 0);
  ctx.quadraticCurveTo(-3.5, -3.5, 0, -34);
  ctx.closePath();
  const starGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, 34);
  starGrad.addColorStop(0, 'rgba(255, 252, 238, 0.98)');
  starGrad.addColorStop(0.45, 'rgba(246, 214, 148, 0.85)');
  starGrad.addColorStop(1, 'rgba(232, 186, 108, 0.05)');
  ctx.fillStyle = starGrad;
  ctx.fill();

  // 纤细外菱框（呼应复古铜版书签审美）
  ctx.strokeStyle = 'rgba(248, 224, 168, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(18, 0);
  ctx.lineTo(0, 18);
  ctx.lineTo(-18, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 解析朋友专属扉页参数 (?from=&to=&note=)，做长度裁剪与纯文本清洗
function readDedicationParams() {
  try {
    const p = new URLSearchParams(window.location.search || '');
    const clean = (v, maxLen) => String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
    const from = clean(p.get('from'), 24);
    const to = clean(p.get('to'), 24);
    const note = clean(p.get('note'), 68);
    if (!from && !to && !note) return null;
    return { from, to, note };
  } catch (_) {
    return null;
  }
}

export function createStory3DWorld({
  scene,
  camera,
  renderer,
  bridgeMidPos = null,
  bridgeStart = null,
  bridgeEnd = null,
  islandPos = null,
  islandDeckY = 3.2,
  cabin = null,
  cabinDoorWorld = null,
  teddyNpc = null,
  islandSnowman = null,
  islandTree = null,
  onSkyAssistPitch = null,
  onSnowScale = null,
  lowSpec = false,
  storyEngine = null,
} = {}) {
  const root = new THREE.Group();
  root.name = 'Story3DWorldRoot';
  scene.add(root);

  // Round 17: 32x18 可弯曲天空翻卷引擎 + 动作 2 专属云层凹痕软幕
  const skyPageCurl = createSkyPageCurlSystem({ scene, camera });
  const cloudDentVeil = createCloudDentVeil({ scene });

  const bundleCache = new Map();
  const bundlePromises = new Map();

  async function loadBundle(name) {
    if (bundleCache.has(name)) return bundleCache.get(name);
    if (bundlePromises.has(name)) return bundlePromises.get(name);
    const p = (async () => {
      try {
        const inlineMap = typeof window !== 'undefined' ? window.__STORY_GLB_ASSETS : null;
        const loader = makeLoader();
        let gltf;
        if (inlineMap && (
          inlineMap[name]
          || (name === 'story_hand_lod0' && inlineMap.story_hand)
          || (name === 'story_bridge_lantern_lod0' && inlineMap.story_bridge_lantern)
        )) {
          const fallbackName = name === 'story_hand_lod0'
            ? 'story_hand'
            : (name === 'story_bridge_lantern_lod0' ? 'story_bridge_lantern' : name);
          gltf = await loader.loadAsync(inlineMap[name] || inlineMap[fallbackName]);
        } else {
          gltf = await loader.loadAsync(`${BUNDLE_BASE}/${name}.glb?v=20261218r17`);
        }
        // 默认不投射动态阴影，仅接收，守住移动端性能红线
        gltf.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });
        bundleCache.set(name, gltf);
        return gltf;
      } catch (err) {
        console.warn(`[story-3d] lazy bundle ${name} unavailable (safe fallback):`, err?.message || err);
        return null;
      }
    })();
    bundlePromises.set(name, p);
    return p;
  }

  // ── 1. 纸边世界组状态 ───────────────────────────────────────────────────────
  let ridgeCreaseObj = null;
  let bridgePageObj = null;
  let skyRiftObj = null;
  let pageStormObj = null;
  let ridgeRevealTimer = 0;
  let skyRiftProgress = 0;
  let skyRiftTarget = 0;
  let bridgeCurlPulse = 0;
  let bridgeSplitTarget = 0;
  let pageStormTimer = 0;
  let coreMounted = false;

  // 提灯纸纹贴花（跟随玩家脚下，仅提灯开启时可见，零改写地形材质）
  const paperGrainTex = createPaperGrainTexture();

  // ── 1.5 克制暖金「星标」远景轻引导（5 处关键剧情点，走近 < 2.6m 优雅淡出）──
  const starBeaconTex = createStarBeaconTexture();
  const starBeaconGroup = new THREE.Group();
  starBeaconGroup.name = 'StoryStarBeacons';
  root.add(starBeaconGroup);

  const _tmpStarVec = new THREE.Vector3();
  const starBeaconDefs = [
    {
      id: 'bridge_hook',
      label: '桥头空钩',
      indoorOnly: false,
      baseScale: 0.90,
      phase: 0.0,
      resolvePos(out) {
        if (bridgeHookSlot && bridgeAnchorGroup?.visible) {
          bridgeHookSlot.getWorldPosition(out);
          out.y += 0.72;
          return true;
        }
        if (bridgeStart) {
          out.set(bridgeStart.x, (bridgeMidPos?.y ?? 2.4) + 1.95, bridgeStart.z);
          return true;
        }
        return false;
      },
    },
    {
      id: 'teddy',
      label: '守灯小熊泰迪',
      indoorOnly: false,
      baseScale: 0.92,
      phase: 1.3,
      resolvePos(out) {
        if (teddyNpc?.root) {
          teddyNpc.root.getWorldPosition(out);
          out.y += 2.15;
          return true;
        }
        return false;
      },
    },
    {
      id: 'snowman',
      label: '小岛雪人',
      indoorOnly: false,
      baseScale: 0.96,
      phase: 2.5,
      resolvePos(out) {
        if (islandSnowman?.position) {
          out.set(islandSnowman.position.x, islandSnowman.position.y + 2.65, islandSnowman.position.z);
          return true;
        }
        if (islandPos) {
          out.set(islandPos.x + 2.4, islandDeckY + 2.65, islandPos.z + 2.2);
          return true;
        }
        return false;
      },
    },
    {
      id: 'cabin_door',
      label: '木屋大门',
      indoorOnly: false,
      baseScale: 0.98,
      phase: 3.7,
      resolvePos(out) {
        const door = cabinDoorWorld || cabin?.doorWorld?.();
        if (door) {
          out.set(door.x, door.y + 2.65, door.z);
          return true;
        }
        if (cabin?.root) {
          cabin.root.getWorldPosition(out);
          out.y += 3.2;
          return true;
        }
        return false;
      },
    },
    {
      id: 'hearth_stockings',
      label: '壁炉圣诞袜',
      indoorOnly: true,
      baseScale: 0.42,
      phase: 4.9,
      resolvePos(out) {
        const stock = cabin?.root?.getObjectByName?.('Stocking_Unfinished');
        if (stock) {
          stock.getWorldPosition(out);
          out.y += 0.45;
          return true;
        }
        if (cabin?.root) {
          out.set(0, 1.95, -2.55);
          cabin.root.localToWorld(out);
          return true;
        }
        return false;
      },
    },
  ];

  const starBeacons = starBeaconDefs.map((def) => {
    const mat = new THREE.SpriteMaterial({
      map: starBeaconTex,
      color: 0xffe4aa,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.name = `star-beacon-${def.id}`;
    sp.visible = false;
    sp.renderOrder = 12;
    starBeaconGroup.add(sp);
    return { def, sprite: sp, mat, lastDist: Infinity, lastOpacity: 0 };
  });
  const paperGrainMat = new THREE.MeshBasicMaterial({
    map: paperGrainTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const paperGrainDecal = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.0), paperGrainMat);
  paperGrainDecal.rotation.x = -Math.PI / 2;
  paperGrainDecal.visible = false;
  paperGrainDecal.renderOrder = 3;
  root.add(paperGrainDecal);

  // 唯一新增动态光源（泰迪可提铜灯，开启时柔和照亮脚下纸纹）
  const lanternLight = new THREE.PointLight(0xffbc68, 0.0, 7.5, 1.8);
  lanternLight.castShadow = false;
  lanternLight.visible = false;
  root.add(lanternLight);

  // ── 2. 纸屑粒子系统（流畅 <= 480，高画质 <= 1200）─────────────────────────────
  const confettiMax = lowSpec ? 420 : 1100;
  const confettiGeo = new THREE.BufferGeometry();
  const confettiPos = new Float32Array(confettiMax * 3);
  const confettiVel = new Float32Array(confettiMax * 3);
  const confettiLife = new Float32Array(confettiMax);
  confettiGeo.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
  const confettiMat = new THREE.PointsMaterial({
    color: 0xf7efe0,
    size: lowSpec ? 0.09 : 0.11,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const confettiPoints = new THREE.Points(confettiGeo, confettiMat);
  confettiPoints.frustumCulled = false;
  confettiPoints.visible = false;
  root.add(confettiPoints);
  let confettiActive = 0;

  function spawnPaperConfetti(origin, count = 140, spread = 2.4) {
    const n = Math.min(count, confettiMax);
    const ox = origin?.x ?? camera.position.x;
    const oy = (origin?.y ?? camera.position.y) + 0.6;
    const oz = origin?.z ?? camera.position.z;
    for (let i = 0; i < n; i++) {
      const idx = (confettiActive + i) % confettiMax;
      confettiPos[idx * 3] = ox + (Math.random() - 0.5) * spread;
      confettiPos[idx * 3 + 1] = oy + Math.random() * (spread * 0.7);
      confettiPos[idx * 3 + 2] = oz + (Math.random() - 0.5) * spread;
      confettiVel[idx * 3] = (Math.random() - 0.5) * 1.1;
      confettiVel[idx * 3 + 1] = 0.6 + Math.random() * 1.4;
      confettiVel[idx * 3 + 2] = (Math.random() - 0.5) * 1.1;
      confettiLife[idx] = 2.4 + Math.random() * 2.2;
    }
    confettiActive = (confettiActive + n) % confettiMax;
    confettiGeo.attributes.position.needsUpdate = true;
    confettiPoints.visible = true;
  }

  async function ensureCoreMounted() {
    if (coreMounted) return true;
    const gltf = await loadBundle('story_core');
    if (!gltf) return false;
    coreMounted = true;

    const src = gltf.scene;
    const bridgeYaw = (bridgeStart && bridgeEnd)
      ? Math.atan2(bridgeEnd.x - bridgeStart.x, bridgeEnd.z - bridgeStart.z)
      : 0;

    // 1.1 远山折痕带
    const rc = src.getObjectByName('fsv_story_ridge_crease_lod0');
    if (rc) {
      ridgeCreaseObj = rc.clone(true);
      ridgeCreaseObj.position.set(islandPos?.x ?? 0, 56, (islandPos?.z ?? 0) - 260);
      ridgeCreaseObj.scale.set(3.2, 1.0, 2.2);
      ridgeCreaseObj.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.transparent = true;
          o.material.opacity = 0.0;
          o.material.depthWrite = false;
          o.material.polygonOffset = true;
          o.material.polygonOffsetFactor = -2;
        }
      });
      ridgeCreaseObj.visible = false;
      root.add(ridgeCreaseObj);
    }

    // 1.2 桥尽头页边
    const bp = src.getObjectByName('fsv_story_bridge_page_edge_lod0');
    if (bp && bridgeMidPos) {
      bridgePageObj = bp.clone(true);
      bridgePageObj.position.set(bridgeMidPos.x, bridgeMidPos.y + 0.035, bridgeMidPos.z);
      bridgePageObj.rotation.y = bridgeYaw;
      bridgePageObj.visible = false;
      root.add(bridgePageObj);
    }

    // 1.3 天空撕纸裂缝
    const sr = src.getObjectByName('fsv_story_sky_rift_lod0');
    if (sr) {
      skyRiftObj = sr.clone(true);
      skyRiftObj.position.set(islandPos?.x ?? 0, 74, (islandPos?.z ?? 0) - 95);
      skyRiftObj.scale.set(0.01, 1.0, 1.0);
      skyRiftObj.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.fog = false;
          o.material.depthWrite = false;
        }
      });
      skyRiftObj.visible = false;
      root.add(skyRiftObj);
    }

    // 1.8 翻页风暴大书页
    const ps = src.getObjectByName('fsv_story_page_storm_sheet_lod0');
    if (ps) {
      pageStormObj = ps.clone(true);
      pageStormObj.visible = false;
      pageStormObj.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.side = THREE.DoubleSide;
          o.material.transparent = true;
          o.material.opacity = 0.72;
        }
      });
      root.add(pageStormObj);
    }

    return true;
  }

  // ── 3. 莉娜之手（双档 LOD0 14.3k / LOD1 5.4k 同 16 骨 + 3 形态键 + 6 动作 + 5 档老化）与埃利亚斯第一人称手 ──
  let handRoot = null;
  let handMixer = null;
  let handActions = {};
  let handMesh = null;
  let ringGoldMesh = null;
  let ringSilverMesh = null;
  let cuffMesh = null;
  let eliasFpHand = null;
  let handAgeUniforms = null;
  let handDualAgingReady = false;
  const YEAR_AGE_WEIGHTS = [0.0, 0.22, 0.48, 0.76, 1.0];
  // Round 17: 逐年手速曲线（1→5 年依次放慢；第 5 年 0.55x 并叠加 8Hz 2-3px 轻颤）
  const YEAR_SPEED_SCALES = [1.00, 0.88, 0.76, 0.65, 0.55];
  function getYearSpeedScale(year = lastAppliedHandYear) {
    const idx = Math.max(1, Math.min(5, Math.round(Number(year) || 1))) - 1;
    return YEAR_SPEED_SCALES[idx] ?? 1.0;
  }
  let handVisibleTimer = 0;
  let eliasHandTimer = 0;
  let handLoaded = false;
  let lastAppliedHandYear = 1;
  let handTargetLod = lowSpec ? 'lod1' : 'lod0'; // 'lod0'=精细档(14.3k+2K), 'lod1'=流畅档(5.4k+1K)
  let handLoadedLod = null;
  let handLodSwitchSeq = 0;
  let handCueToken = 0;
  let handPhase = 'hidden'; // 'hidden' | 'entering' | 'holding' | 'exiting'
  let handPhaseT = 0;
  let handActiveAction = '';
  let handCurrentClipAction = null;
  let pendingHandLod = null;
  let handFollowIdle = false;
  let handIdleSwitched = false;
  const PROCEDURAL_GESTURES = ['lina_hand_tap_fingers', 'lina_hand_withdraw', 'lina_hand_hesitate'];
  let activeProceduralGesture = null;
  let proceduralElapsed = 0;
  let lastHandPlayerX = null;
  let lastHandPlayerZ = null;
  let hesitateRetreatK = 0;
  const _smoothProc = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0 };
  const HAND_BASE_ROT = { x: 0.75, y: 1.18, z: 0.54 };
  const HAND_ENTER_DUR = 0.85;
  const HAND_EXIT_DUR = 0.90;
  const HAND_OFFSCREEN_DELTA = new THREE.Vector3(1.15, 0.92, 0.35);
  const _handAnchor = new THREE.Vector3();

  function computeHandAnchor(out) {
    const aspect = Math.max(
      1.0,
      Math.min(2.6, camera?.aspect || ((typeof window !== 'undefined' ? window.innerWidth : 1280) / Math.max(1, typeof window !== 'undefined' ? window.innerHeight : 720))),
    );
    const baseZ = -2.24;
    const fovRad = THREE.MathUtils.degToRad(camera?.fov || 52);
    const visH = 2.0 * Math.tan(fovRad * 0.5) * Math.abs(baseZ);
    const visW = visH * aspect;
    // 与 100% 满屏翻页纸张的右上边角锚点精确同步：指尖落在视口右上纸角，针织袖口严守视口外（适配 16:9 与 2.16:1 横屏）
    const baseX = THREE.MathUtils.clamp(visW * 0.455, 1.12, 2.38);
    const baseY = THREE.MathUtils.clamp(visH * 0.365, 0.68, 0.92);
    return out.set(baseX, baseY, baseZ);
  }

  function getHandBundleNameForLod(lod) {
    return lod === 'lod0' ? 'story_hand_lod0' : 'story_hand';
  }

  const handMountCache = new Map();

  async function ensureHandMounted(forceLod = null) {
    const desiredLod = forceLod || handTargetLod;
    if (handLoaded && handLoadedLod === desiredLod && handMesh) return true;
    const seq = ++handLodSwitchSeq;

    let entry = handMountCache.get(desiredLod) || null;
    let actualLod = desiredLod;

    if (!entry) {
      const bundleName = getHandBundleNameForLod(desiredLod);
      let gltf = await loadBundle(bundleName);
      if (!gltf && desiredLod === 'lod0') {
        gltf = await loadBundle('story_hand');
        actualLod = 'lod1';
        entry = handMountCache.get('lod1') || null;
      }
      if (!gltf || seq !== handLodSwitchSeq) return false;

      if (!entry) {
        const rig = gltf.scene.getObjectByName('fsv_story_lina_hand_rig') || gltf.scene;
        rig.traverse((o) => {
          if (o.isMesh || o.isSkinnedMesh) {
            // 防止骨骼动画在视口边缘被错误视锥裁剪
            o.frustumCulled = false;
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });

        const hMesh = rig.getObjectByName('fsv_story_lina_hand_lod0');
        const gMesh = rig.getObjectByName('fsv_story_lina_ring_gold_lod0');
        const sMesh = rig.getObjectByName('fsv_story_lina_ring_silver_lod0');
        const cMesh = rig.getObjectByName('fsv_story_lina_cuff_lod0');

        let ageUniforms = null;
        let dualReady = false;
        const agedCarrier = rig.getObjectByName('fsv_story_lina_hand_aged_mat_carrier')
          || gltf.scene.getObjectByName('fsv_story_lina_hand_aged_mat_carrier');
        if (agedCarrier) {
          agedCarrier.visible = false;
          const agedMat = Array.isArray(agedCarrier.material) ? agedCarrier.material[0] : agedCarrier.material;
          const baseMat = hMesh?.material ? (Array.isArray(hMesh.material) ? hMesh.material[0] : hMesh.material) : null;
          if (baseMat && agedMat?.map && agedMat?.normalMap) {
            ageUniforms = {
              uAge: { value: 0.0 },
              uAgedMap: { value: agedMat.map },
              uAgedNormalMap: { value: agedMat.normalMap },
              uAgedRoughMap: { value: agedMat.roughnessMap || baseMat.roughnessMap || null },
            };
            const hasAgedRough = !!ageUniforms.uAgedRoughMap.value;
            baseMat.color?.setHex(0xffffff);
            baseMat.onBeforeCompile = (shader) => {
              shader.uniforms.uAge = ageUniforms.uAge;
              shader.uniforms.uAgedMap = ageUniforms.uAgedMap;
              shader.uniforms.uAgedNormalMap = ageUniforms.uAgedNormalMap;
              if (hasAgedRough) shader.uniforms.uAgedRoughMap = ageUniforms.uAgedRoughMap;
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <common>',
                  `#include <common>
                  uniform float uAge;
                  uniform sampler2D uAgedMap;
                  uniform sampler2D uAgedNormalMap;
                  ${hasAgedRough ? 'uniform sampler2D uAgedRoughMap;' : ''}`,
                )
                .replace(
                  '#include <map_fragment>',
                  `#ifdef USE_MAP
                    vec4 sampledYoungColor = texture2D( map, vMapUv );
                    vec4 sampledAgedColor = texture2D( uAgedMap, vMapUv );
                    diffuseColor *= mix( sampledYoungColor, sampledAgedColor, clamp(uAge, 0.0, 1.0) );
                  #endif`,
                )
                .replace(
                  '#include <roughnessmap_fragment>',
                  `float roughnessFactor = roughness;
                  #ifdef USE_ROUGHNESSMAP
                    vec4 texelRoughness = ${hasAgedRough
                      ? 'mix( texture2D( roughnessMap, vRoughnessMapUv ), texture2D( uAgedRoughMap, vRoughnessMapUv ), clamp(uAge, 0.0, 1.0) )'
                      : 'texture2D( roughnessMap, vRoughnessMapUv )'};
                    roughnessFactor *= texelRoughness.g;
                  #endif`,
                )
                .replace(
                  '#include <normal_fragment_maps>',
                  `#ifdef USE_NORMALMAP_TANGENTSPACE
                    vec3 mapN = mix( texture2D( normalMap, vNormalMapUv ).xyz, texture2D( uAgedNormalMap, vNormalMapUv ).xyz, clamp(uAge, 0.0, 1.0) ) * 2.0 - 1.0;
                    mapN.xy *= normalScale;
                    normal = normalize( tbn * mapN );
                  #endif`,
                );
            };
            baseMat.customProgramCacheKey = () => `lina_hand_dual_aging_v4_${actualLod}`;
            baseMat.needsUpdate = true;
            dualReady = true;
          }
        }

        const applyWarmLampFill = (mesh, hex, intensity) => {
          if (!mesh?.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m && m.emissive) {
              m.emissive.setHex(hex);
              m.emissiveIntensity = intensity;
            }
          }
        };
        applyWarmLampFill(hMesh, 0x4a311f, 0.22);
        applyWarmLampFill(cMesh, 0x261d16, 0.18);
        applyWarmLampFill(gMesh, 0xb6862e, 0.50);
        applyWarmLampFill(sMesh, 0x8b98ae, 0.45);

        const mixer = new THREE.AnimationMixer(rig);
        const actions = {};
        for (const clip of gltf.animations || []) {
          actions[clip.name] = mixer.clipAction(clip);
        }

        const eh = gltf.scene.getObjectByName('fsv_story_elias_fp_hand_lod0') || null;
        if (eh) {
          eh.traverse((o) => {
            if (o.isMesh) {
              o.frustumCulled = false;
              o.castShadow = false;
            }
          });
          applyWarmLampFill(eh, 0x3b2a1c, 0.26);
          eh.position.set(0.24, -0.24, -0.48);
          eh.rotation.set(0.45, -0.35, 0.15);
          eh.visible = false;
        }

        entry = { rig, handMesh: hMesh, ringGoldMesh: gMesh, ringSilverMesh: sMesh, cuffMesh: cMesh, mixer, actions, ageUniforms, dualReady, eliasFpHand: eh };
        handMountCache.set(actualLod, entry);
      }
    }

    if (seq !== handLodSwitchSeq) return false;

    const prevVisible = !!handRoot?.visible;
    const prevAction = handActiveAction;
    if (!handRoot) {
      handRoot = new THREE.Group();
      handRoot.name = 'LinaHandStage';
      handRoot.visible = false;
      computeHandAnchor(_handAnchor);
      handRoot.position.copy(_handAnchor).add(HAND_OFFSCREEN_DELTA);
      // 天际巨手俯临姿态（ZXY）：ry=+68° 探向天幕中上方、rx=+43° 手背 3/4 朝向镜头（皱纹/老年斑/双戒/指甲清晰可辨）、rz=+31° 从苍穹温柔垂抚山谷
      handRoot.rotation.order = 'ZXY';
      handRoot.rotation.set(0.75, 1.18, 0.54);
      handRoot.scale.setScalar(1.26);
      camera.add(handRoot);
    }

    // 切换挂载的 rig（复用缓存，零重复解析、零丢模型）
    while (handRoot.children.length > 0) {
      handRoot.remove(handRoot.children[0]);
    }
    entry.rig.traverse((o) => {
      if (o.isMesh) {
        o.renderOrder = 98;
      }
    });
    handRoot.add(entry.rig);
    handRoot.visible = prevVisible;

    if (eliasFpHand && eliasFpHand !== entry.eliasFpHand && eliasFpHand.parent) {
      eliasFpHand.parent.remove(eliasFpHand);
    }
    eliasFpHand = entry.eliasFpHand;
    if (eliasFpHand && !eliasFpHand.parent) {
      camera.add(eliasFpHand);
    }

    handMesh = entry.handMesh;
    ringGoldMesh = entry.ringGoldMesh;
    ringSilverMesh = entry.ringSilverMesh;
    cuffMesh = entry.cuffMesh;
    handMixer = entry.mixer;
    handActions = entry.actions;
    handAgeUniforms = entry.ageUniforms;
    handDualAgingReady = entry.dualReady;
    handLoaded = true;
    handLoadedLod = actualLod;

    applyHandAgingTier(lastAppliedHandYear || storyEngine?.getState?.()?.year || 1);
    if (prevVisible && prevAction && handActions[prevAction]) {
      handMixer.stopAllAction();
      handActions[prevAction].reset().play();
    }
    return true;
  }

  // ── 3B. 桥头提灯、铸铁空钩与断绳（双档 LOD0 2K / LOD1 1K 零首屏延迟加载）────
  const BRIDGE_LANTERN_BAIL_Y = 0.3319;
  const HOOK_CRADLE_LOCAL = new THREE.Vector3(0.0, 0.012, 0.155);
  let bridgeLanternTargetLod = lowSpec ? 'lod1' : 'lod0';
  let bridgeLanternLoaded = false;
  let bridgeLanternLoadedLod = null;
  let bridgeLanternLoading = false;
  let bridgeLanternLodSwitchSeq = 0;
  let bridgeLanternDeferredTriggered = false;
  const bridgeLanternMountCache = new Map();

  let bridgeAnchorGroup = null;
  let bridgeHookSlot = null;
  let bridgeRopeSlot = null;
  let bridgeHangingPivot = null;
  let bridgeHangingLanternGroup = null;
  let bridgeHangingGlowMats = [];
  let fpLanternRoot = null;
  let fpLanternSlot = null;
  let fpLanternGlowMats = [];
  const bridgeHookWorldPos = new THREE.Vector3();
  const bridgeHangingLightPos = new THREE.Vector3();

  function getBridgeLanternBundleName(lod) {
    return lod === 'lod0' ? 'story_bridge_lantern_lod0' : 'story_bridge_lantern';
  }

  function ensureBridgeLanternRig() {
    if (!bridgeAnchorGroup && bridgeStart && bridgeEnd) {
      const dx = bridgeEnd.x - bridgeStart.x;
      const dz = bridgeEnd.z - bridgeStart.z;
      const spanLen = Math.hypot(dx, dz) || 1;
      const fwdX = dx / spanLen;
      const fwdZ = dz / spanLen;
      // 玩家站在桥头面朝河心岛方向的右侧栏杆向量（Three.js 右手系 fwd × up = (-fwdZ, 0, fwdX)）
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const bridgeYaw = Math.atan2(fwdX, fwdZ);

      const bq0 = typeof window !== 'undefined' ? window.__dbg?.bridgeQuery?.(bridgeStart.x, bridgeStart.z) : null;
      const bqNext = typeof window !== 'undefined'
        ? window.__dbg?.bridgeQuery?.(bridgeStart.x + fwdX * 0.65, bridgeStart.z + fwdZ * 0.65)
        : null;
      const gFallback = typeof window !== 'undefined'
        ? window.__dbg?.getGroundHeight?.(bridgeStart.x, bridgeStart.z)
        : null;
      const c0Y = bq0
        ? (bq0.y - 0.055)
        : (typeof gFallback === 'number' ? gFallback : ((bridgeMidPos?.y ?? 1.2) - 1.2));
      const cRopeY = bqNext ? (bqNext.y - 0.055) : c0Y;

      // 桥头右侧立柱中心（main.js HALFW=1.32 + 0.06 = 1.38m）
      const postOffset = 1.38;
      const postX = bridgeStart.x + rightX * postOffset;
      const postZ = bridgeStart.z + rightZ * postOffset;

      // 锻铁空钩钉在右侧木柱面向桥面内侧并微偏入桥方向（23°），背板贴实木柱零悬空零穿模
      const hRawX = -rightX * 0.92 - fwdX * 0.39;
      const hRawZ = -rightZ * 0.92 - fwdZ * 0.39;
      const hLen = Math.hypot(hRawX, hRawZ) || 1;
      const hookDirX = hRawX / hLen;
      const hookDirZ = hRawZ / hLen;
      const hookYaw = Math.atan2(hookDirX, hookDirZ);
      const hookMountY = c0Y + 0.90; // 稳落在右侧木柱中上部实木段，与柱顶原装方灯留出呼吸间隙，提灯挂回时自然垂落不遮灯

      bridgeAnchorGroup = new THREE.Group();
      bridgeAnchorGroup.name = 'BridgeHeadLanternAnchor';
      bridgeAnchorGroup.userData.bridgeYaw = bridgeYaw;
      root.add(bridgeAnchorGroup);

      bridgeHookSlot = new THREE.Group();
      bridgeHookSlot.name = 'BridgeHookSlot';
      bridgeHookSlot.position.set(postX + hookDirX * 0.082, hookMountY, postZ + hookDirZ * 0.082);
      bridgeHookSlot.rotation.y = hookYaw;
      bridgeAnchorGroup.add(bridgeHookSlot);

      // 提灯挂回空钩时的精确枢轴：与钩嘴承重鞍位 (0, +0.012, +0.155) 严丝合缝
      bridgeHangingPivot = new THREE.Group();
      bridgeHangingPivot.name = 'BridgeHangingLanternPivot';
      bridgeHangingPivot.position.copy(HOOK_CRADLE_LOCAL);
      bridgeHangingPivot.visible = false;
      bridgeHookSlot.add(bridgeHangingPivot);

      bridgeHangingLanternGroup = new THREE.Group();
      bridgeHangingLanternGroup.name = 'BridgeHangingLanternMeshGroup';
      bridgeHangingLanternGroup.position.set(0, -BRIDGE_LANTERN_BAIL_Y, 0);
      bridgeHangingPivot.add(bridgeHangingLanternGroup);

      // 同侧桥头第一段顶栏缠绕断绳（距立柱 +0.62m，按第一段扶手 2.45m 实测斜率与居中套箍高度精准贴合）
      const ropeDist = 0.62;
      const bqSeg = typeof window !== 'undefined'
        ? window.__dbg?.bridgeQuery?.(bridgeStart.x + fwdX * 2.45, bridgeStart.z + fwdZ * 2.45)
        : null;
      const cSegY = bqSeg ? (bqSeg.y - 0.055) : cRopeY;
      const railSlopeY = bqSeg ? (c0Y + (cSegY - c0Y) * (ropeDist / 2.45)) : cRopeY;
      const ropeX = bridgeStart.x + fwdX * ropeDist + rightX * postOffset;
      const ropeZ = bridgeStart.z + fwdZ * ropeDist + rightZ * postOffset;
      const slopeAngle = bqSeg
        ? Math.atan2(cSegY - c0Y, 2.45)
        : Math.atan2(cRopeY - c0Y, 0.65);

      bridgeRopeSlot = new THREE.Group();
      bridgeRopeSlot.name = 'BridgeRopeSlot';
      bridgeRopeSlot.position.set(ropeX, railSlopeY + 1.035, ropeZ);
      bridgeRopeSlot.rotation.order = 'YXZ';
      bridgeRopeSlot.rotation.y = Math.atan2(-fwdZ, fwdX);
      bridgeRopeSlot.rotation.z = slopeAngle;
      bridgeAnchorGroup.add(bridgeRopeSlot);

      bridgeAnchorGroup.updateMatrixWorld(true);
      bridgeHookSlot.getWorldPosition(bridgeHookWorldPos);
      bridgeHangingPivot.getWorldPosition(bridgeHangingLightPos);
      bridgeHangingLightPos.y -= 0.16;
    }

    if (!fpLanternRoot && camera) {
      fpLanternRoot = new THREE.Group();
      fpLanternRoot.name = 'FirstPersonBrassLantern';
      fpLanternRoot.position.set(0.30, -0.19, -0.56);
      fpLanternRoot.rotation.set(0.04, -0.32, 0.03);
      fpLanternRoot.scale.setScalar(0.66);
      fpLanternRoot.visible = false;
      camera.add(fpLanternRoot);

      fpLanternSlot = new THREE.Group();
      fpLanternSlot.name = 'FirstPersonBrassLanternSlot';
      fpLanternSlot.position.set(0, -BRIDGE_LANTERN_BAIL_Y * 0.55, 0);
      fpLanternRoot.add(fpLanternSlot);
    }
  }

  function collectLanternGlowMats(obj, outArr) {
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
        if (/_glow/i.test(o.name || '') && o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          const cloned = mats.map((m) => {
            const cm = m.clone();
            if (cm.emissive) {
              cm.emissive.setHex(0xffae4c);
              cm.emissiveIntensity = 2.35;
            }
            cm.toneMapped = false;
            outArr.push(cm);
            return cm;
          });
          o.material = Array.isArray(o.material) ? cloned : cloned[0];
        }
      }
    });
  }

  async function ensureBridgeLanternMounted(forceLod = null) {
    const desiredLod = forceLod || bridgeLanternTargetLod;
    if (bridgeLanternLoaded && bridgeLanternLoadedLod === desiredLod) return true;
    const seq = ++bridgeLanternLodSwitchSeq;
    bridgeLanternLoading = true;

    let entry = bridgeLanternMountCache.get(desiredLod) || null;
    let actualLod = desiredLod;

    if (!entry) {
      const bundleName = getBridgeLanternBundleName(desiredLod);
      let gltf = await loadBundle(bundleName);
      if (!gltf && desiredLod === 'lod0') {
        gltf = await loadBundle('story_bridge_lantern');
        actualLod = 'lod1';
        entry = bridgeLanternMountCache.get('lod1') || null;
      }
      if (!gltf || seq !== bridgeLanternLodSwitchSeq) {
        bridgeLanternLoading = false;
        return false;
      }

      if (!entry) {
        const suffix = actualLod === 'lod0' ? 'lod0' : 'lod1';
        const src = gltf.scene;
        const hookSrc = src.getObjectByName(`fsv_story_bridge_hook_${suffix}`)
          || src.getObjectByName('fsv_story_bridge_hook_lod0')
          || src.getObjectByName('fsv_story_bridge_hook_lod1');
        const ropeSrc = src.getObjectByName(`fsv_story_bridge_rope_${suffix}`)
          || src.getObjectByName('fsv_story_bridge_rope_lod0')
          || src.getObjectByName('fsv_story_bridge_rope_lod1');
        const bodySrc = src.getObjectByName(`fsv_story_bridge_lantern_${suffix}`)
          || src.getObjectByName('fsv_story_bridge_lantern_lod0')
          || src.getObjectByName('fsv_story_bridge_lantern_lod1');
        const glowSrc = src.getObjectByName(`fsv_story_bridge_lantern_glow_${suffix}`)
          || src.getObjectByName('fsv_story_bridge_lantern_glow_lod0')
          || src.getObjectByName('fsv_story_bridge_lantern_glow_lod1');

        const buildLanternClone = () => {
          const g = new THREE.Group();
          const gmats = [];
          if (bodySrc) {
            const b = bodySrc.clone(true);
            b.position.set(0, 0, 0);
            b.rotation.set(0, 0, 0);
            b.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
            g.add(b);
          }
          if (glowSrc) {
            const gl = glowSrc.clone(true);
            gl.position.set(0, 0, 0);
            gl.rotation.set(0, 0, 0);
            collectLanternGlowMats(gl, gmats);
            g.add(gl);
          }
          return { group: g, glowMats: gmats };
        };

        const hookMesh = hookSrc ? hookSrc.clone(true) : null;
        if (hookMesh) {
          hookMesh.position.set(0, 0, 0);
          hookMesh.rotation.set(0, 0, 0);
        }
        const ropeMesh = ropeSrc ? ropeSrc.clone(true) : null;
        if (ropeMesh) {
          ropeMesh.position.set(0, 0, 0);
          ropeMesh.rotation.set(0, 0, 0);
        }
        const hanging = buildLanternClone();
        const held = buildLanternClone();
        held.group.traverse((o) => {
          if (o.isMesh) {
            o.frustumCulled = false;
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });

        const countObjTris = (o) => {
          let total = 0;
          o?.traverse?.((n) => {
            if (n.isMesh && n.geometry) {
              total += n.geometry.index
                ? Math.round(n.geometry.index.count / 3)
                : Math.round((n.geometry.attributes?.position?.count || 0) / 3);
            }
          });
          return total;
        };

        entry = {
          lod: actualLod,
          hookMesh,
          ropeMesh,
          hangingGroup: hanging.group,
          hangingGlowMats: hanging.glowMats,
          heldGroup: held.group,
          heldGlowMats: held.glowMats,
          tris: {
            lantern: countObjTris(bodySrc),
            glow: countObjTris(glowSrc),
            hook: countObjTris(hookSrc),
            rope: countObjTris(ropeSrc),
          },
        };
        bridgeLanternMountCache.set(actualLod, entry);
      }
    }

    if (seq !== bridgeLanternLodSwitchSeq) {
      bridgeLanternLoading = false;
      return false;
    }

    ensureBridgeLanternRig();

    if (bridgeHookSlot) {
      for (let i = bridgeHookSlot.children.length - 1; i >= 0; i--) {
        const ch = bridgeHookSlot.children[i];
        if (ch !== bridgeHangingPivot) bridgeHookSlot.remove(ch);
      }
      if (entry.hookMesh) bridgeHookSlot.add(entry.hookMesh);
    }
    if (bridgeRopeSlot) {
      while (bridgeRopeSlot.children.length > 0) bridgeRopeSlot.remove(bridgeRopeSlot.children[0]);
      if (entry.ropeMesh) bridgeRopeSlot.add(entry.ropeMesh);
    }
    if (bridgeHangingLanternGroup) {
      while (bridgeHangingLanternGroup.children.length > 0) bridgeHangingLanternGroup.remove(bridgeHangingLanternGroup.children[0]);
      bridgeHangingLanternGroup.add(entry.hangingGroup);
      bridgeHangingGlowMats = entry.hangingGlowMats;
    }
    if (fpLanternSlot) {
      while (fpLanternSlot.children.length > 0) fpLanternSlot.remove(fpLanternSlot.children[0]);
      fpLanternSlot.add(entry.heldGroup);
      fpLanternGlowMats = entry.heldGlowMats;
    }

    bridgeLanternLoaded = true;
    bridgeLanternLoadedLod = actualLod;
    bridgeLanternLoading = false;
    return true;
  }

  function setQualityTier(tier = 'high') {
    const nextLod = tier === 'performance' ? 'lod1' : 'lod0';
    const handChanged = nextLod !== handTargetLod;
    const lanternChanged = nextLod !== bridgeLanternTargetLod;
    if (!handChanged && !lanternChanged) return;
    handTargetLod = nextLod;
    bridgeLanternTargetLod = nextLod;
    // 仅在模型已延迟加载后才无缝热切换 LOD，绝不触发首屏预载；若莉娜之手正在入画或 R17 演出中则延后切换，避免动画帧瞬跳抽搐
    if (handLoaded && handLoadedLod !== nextLod) {
      if (handRoot?.visible || r17Seq.active) {
        pendingHandLod = nextLod;
      } else {
        pendingHandLod = null;
        ensureHandMounted(nextLod);
      }
    }
    if (bridgeLanternLoaded && bridgeLanternLoadedLod !== nextLod) {
      ensureBridgeLanternMounted(nextLod);
    }
  }

  function applyHandAgingTier(year = 1) {
    const yIdx = Math.max(1, Math.min(5, Math.round(Number(year) || 1)));
    lastAppliedHandYear = yIdx;
    const cfg = STORY_YEARS[yIdx] || STORY_YEARS[1];
    const ageWeight = YEAR_AGE_WEIGHTS[yIdx - 1] ?? 0.0;
    if (handMesh?.material) {
      const mats = Array.isArray(handMesh.material) ? handMesh.material : [handMesh.material];
      if (mats[0]) {
        if (handDualAgingReady && handAgeUniforms) {
          // 双贴图混合模式：保持底色白乘以完整保留 24→84 岁真实肤色、皱纹法线、老年斑与指甲
          mats[0].color?.setHex(0xffffff);
          handAgeUniforms.uAge.value = ageWeight;
          if (mats[0].normalScale) mats[0].normalScale.setScalar(0.95 + ageWeight * 0.65);
          mats[0].roughness = 0.88 + ageWeight * 0.06;
        } else if (mats[0].color) {
          mats[0].color.setHex(cfg.handSkinHex);
          mats[0].roughness = cfg.handRough;
        }
      }
    }
    if (handMesh?.morphTargetDictionary && handMesh?.morphTargetInfluences) {
      for (const [k, val] of Object.entries(cfg.handMorphs || {})) {
        const idx = handMesh.morphTargetDictionary[k];
        if (idx !== undefined) handMesh.morphTargetInfluences[idx] = val;
      }
    }
    if (ringGoldMesh) ringGoldMesh.visible = !!cfg.showGoldRing;
    if (ringSilverMesh) ringSilverMesh.visible = !!cfg.showSilverRing;
    if (cuffMesh?.material?.color) {
      // Round 17: 灰蓝针织袖口主调（随年份微微泛灰，仅在极限动作边缘隐约可见，不露胶囊截断面）
      const knitHexByYear = [0x6a7d94, 0x62748a, 0x5a6b80, 0x526174, 0x4b5868];
      const cuffHex = knitHexByYear[yIdx - 1] ?? cfg.handCuffHex;
      cuffMesh.material.color.setHex(cuffHex);
      if (cuffMesh.material.emissive) {
        cuffMesh.material.emissive.setHex(cuffHex);
        cuffMesh.material.emissiveIntensity = 0.16;
      }
    }
  }

  // ── 3C. Round 17 五大「天空翻纸与神之手」统一电影演出调度器 ────────────────────
  const r17Seq = {
    active: false,
    kind: null, // 'turn_year' | 'straighten_tree' | 'refuse_close' | 'reconcile_peek' | 'finale_hover' | 'finale_close' | 'finale_turn' | 'tap_paper'
    elapsed: 0,
    duration: 0,
    speedScale: 1.0,
    fromYear: 1,
    toYear: 2,
    year: 1,
    yearApplied: false,
    onYearApplied: null,
    onComplete: null,
    cuesFired: new Set(),
    lastActionSummary: null,
  };
  const _fingerWorldTmp = new THREE.Vector3();
  const _cloudCenterTmp = new THREE.Vector3();

  function finishR17Sequence({ restoreSnow = true, completed = false } = {}) {
    if (!r17Seq.active) return;
    const doneCb = completed ? r17Seq.onComplete : null;
    r17Seq.active = false;
    r17Seq.kind = null;
    r17Seq.onYearApplied = null;
    r17Seq.onComplete = null;
    skyPageCurl.setState({ visible: false, opacity: 0, curlProgress: 0, pinchWeight: 0, riftOpen: 0, riftWarmth: 0, closeDarken: 0 });
    cloudDentVeil.setCloudState({ visible: false, dentActive: 0, opacity: 0 });
    window.__fsvAudio?.setSkyTurnAudioState?.({ active: false });
    if (restoreSnow) onSnowScale?.(1.0);
    onSkyAssistPitch?.({ active: false });
    if (handMixer) {
      try { handMixer.stopAllAction(); } catch (_) {}
    }
    handCurrentClipAction = null;
    if (typeof doneCb === 'function') {
      try { doneCb(); } catch (_) {}
    }
  }

  async function startR17Clip(clipName, { loop = false, speedScale = 1.0 } = {}) {
    const ok = await ensureHandMounted();
    if (!ok || !handRoot) return false;
    applyHandAgingTier(r17Seq.year || storyEngine?.getState?.()?.year || 1);
    handRoot.visible = true;
    handPhase = 'holding';
    handPhaseT = 1;
    handVisibleTimer = 999; // 由 r17Seq 精确控制退场时机
    activeProceduralGesture = null;
    handActiveAction = clipName;
    const act = handActions[clipName] || handActions.lina_hand_enter_hover || Object.values(handActions)[0];
    if (act && handMixer) {
      handMixer.stopAllAction();
      handMixer.timeScale = speedScale;
      act.reset();
      act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      act.clampWhenFinished = !loop;
      act.fadeIn(0.18).play();
      handCurrentClipAction = act;
    }
    return true;
  }

  // 动作 1：蜡印翻年（四拍 6.5s / yearSpeedScale）
  async function playR17TurnYear({ fromYear = 1, toYear = 2, onYearApplied = null, onComplete = null } = {}) {
    const tok = ++handCueToken;
    finishR17Sequence();
    const yFrom = Math.max(1, Math.min(5, Number(fromYear) || 1));
    const yTo = Math.max(1, Math.min(5, Number(toYear) || Math.min(5, yFrom + 1)));
    const spd = getYearSpeedScale(yFrom);
    r17Seq.year = yFrom;
    const ok = await startR17Clip('r17_turn_year_full', { loop: false, speedScale: spd });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'turn_year';
    r17Seq.elapsed = 0;
    r17Seq.duration = 6.5 / spd;
    r17Seq.speedScale = spd;
    r17Seq.fromYear = yFrom;
    r17Seq.toYear = yTo;
    r17Seq.year = yFrom;
    r17Seq.yearApplied = false;
    r17Seq.onYearApplied = onYearApplied;
    r17Seq.onComplete = onComplete;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = `turn_year:${yFrom}->${yTo}`;
    skyPageCurl.clearTaps();
    skyPageCurl.setState({
      visible: true,
      opacity: 0.78,
      yearFrom: yFrom,
      yearTo: yTo,
      curlProgress: 0,
      pinchWeight: 0,
      riftOpen: 0.25,
      riftWarmth: 0.55,
      reanchor: true,
    });
    // 视角柔和上抬 +8°（玩家一动视角即刻打断，绝不强锁）
    onSkyAssistPitch?.({ active: true, deltaDeg: 8 });
    return true;
  }

  // 动作 2：摸圣诞树 / 扶正歪掉的树顶星（2.8s / yearSpeedScale，含云层凹痕与星铃细响）
  async function playR17StraightenTree({ year = null, knockFirst = true } = {}) {
    const tok = ++handCueToken;
    finishR17Sequence();
    const y = Math.max(1, Math.min(5, Number(year || storyEngine?.getState?.()?.year || 1)));
    const spd = getYearSpeedScale(y);
    const clip = y <= 1 ? 'r17_tree_straighten_y1' : 'r17_tree_straighten_y2';
    r17Seq.year = y;
    const ok = await startR17Clip(clip, { loop: false, speedScale: spd });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'straighten_tree';
    r17Seq.elapsed = 0;
    r17Seq.duration = 2.8 / spd;
    r17Seq.speedScale = spd;
    r17Seq.year = y;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = `straighten_tree:y${y}:${clip}`;
    if (knockFirst && islandTree?.knockTreeTilt) {
      islandTree.knockTreeTilt(0.24);
    }
    return true;
  }

  // 动作 3A：生气关天（1.6s，拨开 0.5s -> 顿住 0.4s -> 1.8x 急收 + 暖光熄灭 + 30s 风雪变薄）
  async function playR17RefuseCloseSky({ angrySec = 30 } = {}) {
    const tok = ++handCueToken;
    finishR17Sequence();
    const y = Math.max(1, Math.min(5, Number(storyEngine?.getState?.()?.year || 2)));
    r17Seq.year = y;
    const ok = await startR17Clip('r17_refuse_close_sky', { loop: false, speedScale: 1.0 });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'refuse_close';
    r17Seq.elapsed = 0;
    r17Seq.duration = 1.6;
    r17Seq.speedScale = 1.0;
    r17Seq.year = y;
    r17Seq.angrySec = angrySec;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = 'refuse_close_sky';
    skyPageCurl.setState({
      visible: true,
      opacity: 0.42,
      yearFrom: y,
      yearTo: y,
      curlProgress: 0,
      riftOpen: 0.72,
      riftWarmth: 0.85,
      reanchor: true,
    });
    return true;
  }

  // 动作 3B：做小事哄回（2.0s，先从裂缝探出一根食指试探，再慢慢回暖）
  async function playR17ReconcilePeek() {
    const tok = ++handCueToken;
    finishR17Sequence();
    const y = Math.max(1, Math.min(5, Number(storyEngine?.getState?.()?.year || 2)));
    r17Seq.year = y;
    const ok = await startR17Clip('r17_reconcile_peek_finger', { loop: false, speedScale: 1.0 });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'reconcile_peek';
    r17Seq.elapsed = 0;
    r17Seq.duration = 2.0;
    r17Seq.speedScale = 1.0;
    r17Seq.year = y;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = 'reconcile_peek_finger';
    window.__fsvAudio?.setSkyTurnAudioState?.({ angryQuietSec: 0 });
    skyPageCurl.setState({
      visible: true,
      opacity: 0.30,
      yearFrom: y,
      yearTo: y,
      riftOpen: 0.38,
      riftWarmth: 0.62,
      reanchor: true,
    });
    return true;
  }

  // 动作 4：第 5 年最后一页（悬停等待 / 8s 最慢合书与停雪同步 / 6s 半幅翻页停留 2s）
  async function playR17Finale({ phase = 'hover' } = {}) {
    const tok = ++handCueToken;
    finishR17Sequence({ restoreSnow: phase !== 'close_book' });
    r17Seq.year = 5;
    if (phase === 'close_book') {
      const ok = await startR17Clip('r17_finale_close_book', { loop: false, speedScale: 1.0 });
      if (!ok || tok !== handCueToken) return false;
      r17Seq.active = true;
      r17Seq.kind = 'finale_close';
      r17Seq.elapsed = 0;
      r17Seq.duration = 8.0; // 全游最慢 8.0s
      r17Seq.speedScale = 1.0;
      r17Seq.cuesFired.clear();
      r17Seq.lastActionSummary = 'finale_close_book_8s';
      skyPageCurl.setState({
        visible: true,
        opacity: 0.90,
        yearFrom: 5,
        yearTo: 5,
        curlProgress: 0,
        curlAmplitude: 1.12,
        riftOpen: 0.65,
        riftWarmth: 0.85,
        closeDarken: 0.0,
        reanchor: true,
      });
      window.__fsvAudio?.setSkyTurnAudioState?.({ active: true });
      window.__fsvAudio?.playPaperTurnYear?.(4.2);
      return true;
    }
    if (phase === 'turn_page') {
      const ok = await startR17Clip('r17_finale_turn_page', { loop: false, speedScale: 1.0 });
      if (!ok || tok !== handCueToken) return false;
      r17Seq.active = true;
      r17Seq.kind = 'finale_turn';
      r17Seq.elapsed = 0;
      r17Seq.duration = 6.0;
      r17Seq.speedScale = 1.0;
      r17Seq.cuesFired.clear();
      r17Seq.lastActionSummary = 'finale_turn_page_half_amp';
      skyPageCurl.setState({
        visible: true,
        opacity: 0.85,
        yearFrom: 5,
        yearTo: 5,
        curlProgress: 0,
        curlAmplitude: 0.50, // 幅度减半
        riftOpen: 0.42,
        riftWarmth: 0.65,
        reanchor: true,
      });
      window.__fsvAudio?.setSkyTurnAudioState?.({ active: true });
      window.__fsvAudio?.playPaperTurnYear?.(2.8);
      return true;
    }
    // phase === 'hover'（有界温柔悬停 5.5s 后自动滑出退场，绝不设 9999 死锁，也不重新盖满全屏纸页）
    const ok = await startR17Clip('r17_finale_hover_idle', { loop: true, speedScale: 0.55 });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'finale_hover';
    r17Seq.elapsed = 0;
    r17Seq.duration = 5.5;
    r17Seq.speedScale = 0.55;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = 'finale_hover_idle';
    skyPageCurl.setState({
      visible: false,
      opacity: 0,
      yearFrom: 5,
      yearTo: 5,
      curlProgress: 0,
      riftOpen: 0,
      riftWarmth: 0,
    });
    return true;
  }

  // 动作 5：指尖不耐烦三连敲纸（1.2s，精确 0.25s / 0.50s / 1.00s 三次纸面波纹 + 星点震颤后复原）
  async function playR17TapPaper() {
    const tok = ++handCueToken;
    finishR17Sequence();
    const y = Math.max(1, Math.min(5, Number(storyEngine?.getState?.()?.year || 1)));
    r17Seq.year = y;
    const ok = await startR17Clip('r17_tap_impatient', { loop: false, speedScale: 1.0 });
    if (!ok || tok !== handCueToken) return false;
    r17Seq.active = true;
    r17Seq.kind = 'tap_paper';
    r17Seq.elapsed = 0;
    r17Seq.duration = 2.2; // 1.2s 敲纸 + 1.0s 让波纹与星点自然衰减 100% 复原
    r17Seq.speedScale = 1.0;
    r17Seq.year = y;
    r17Seq.cuesFired.clear();
    r17Seq.lastActionSummary = 'tap_impatient_3x';
    skyPageCurl.clearTaps();
    skyPageCurl.setState({
      visible: true,
      opacity: 0.58,
      yearFrom: y,
      yearTo: y,
      curlProgress: 0,
      riftOpen: 0.22,
      riftWarmth: 0.44,
      reanchor: true,
    });
    return true;
  }

  function updateR17Director(dt, elapsed) {
    skyPageCurl.update(dt, elapsed);
    cloudDentVeil.update(elapsed);
    if (!r17Seq.active) return null;

    r17Seq.elapsed += dt;
    const tReal = r17Seq.elapsed;
    const tNorm = tReal * r17Seq.speedScale; // 映射回标准 1.0x 节拍秒数
    let dPos = { x: 0, y: 0, z: 0 };
    let dRot = { x: 0, y: 0, z: 0 };

    if (r17Seq.kind === 'turn_year') {
      // 4 拍：0-1.2 轻点两下 | 1.2-2.0 捏角折痕+压音+雪减半 | 2.0-5.0 翻卷扫影 | 5.0-6.5 落页抚平收手
      if (tNorm >= 0.45 && !r17Seq.cuesFired.has('tap1')) {
        r17Seq.cuesFired.add('tap1');
        skyPageCurl.triggerTapRipple(0.84, 0.84, 0.55);
        window.__fsvAudio?.playPaperTap?.(0);
      }
      if (tNorm >= 0.85 && !r17Seq.cuesFired.has('tap2')) {
        r17Seq.cuesFired.add('tap2');
        skyPageCurl.triggerTapRipple(0.85, 0.85, 0.65);
        window.__fsvAudio?.playPaperTap?.(1);
      }
      if (tNorm >= 1.20 && !r17Seq.cuesFired.has('pinch_audio')) {
        r17Seq.cuesFired.add('pinch_audio');
        window.__fsvAudio?.setSkyTurnAudioState?.({ active: true });
        onSnowScale?.(0.50); // 翻天期间雪粒子减半保帧率
      }
      if (tNorm >= 2.00 && !r17Seq.cuesFired.has('turn_audio')) {
        r17Seq.cuesFired.add('turn_audio');
        window.__fsvAudio?.playPaperTurnYear?.(3.0 / r17Seq.speedScale);
      }
      if (tNorm >= 3.60 && !r17Seq.yearApplied) {
        r17Seq.yearApplied = true;
        applyHandAgingTier(r17Seq.toYear);
        r17Seq.onYearApplied?.(r17Seq.toYear);
      }
      if (tNorm >= 5.05 && !r17Seq.cuesFired.has('settle_restore')) {
        r17Seq.cuesFired.add('settle_restore');
        window.__fsvAudio?.setSkyTurnAudioState?.({ active: false });
        onSnowScale?.(1.0);
        onSkyAssistPitch?.({ active: false });
      }

      const pinchW = tNorm < 1.2
        ? 0
        : (tNorm < 2.0
            ? THREE.MathUtils.smoothstep(tNorm, 1.2, 1.85)
            : (1.0 - THREE.MathUtils.smoothstep(tNorm, 2.0, 2.45)));
      const rawCurl = THREE.MathUtils.clamp((tNorm - 2.0) / 3.0, 0, 1);
      const curlProg = easePageTurn(rawCurl);
      const fadeIn = THREE.MathUtils.smoothstep(tNorm, 0.0, 0.28);
      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(tNorm, 5.85, 6.5);
      const riftOpen = tNorm < 5.0 ? (0.32 + 0.42 * Math.sin(Math.min(1, rawCurl) * Math.PI)) : (0.32 * fadeOut);

      skyPageCurl.setState({
        visible: true,
        opacity: 1.0 * fadeIn * fadeOut,
        yearFrom: r17Seq.fromYear,
        yearTo: r17Seq.toYear,
        curlProgress: curlProg,
        curlRadius: 0.21,
        curlAmplitude: 1.0,
        pinchWeight: pinchW,
        riftOpen,
        riftWarmth: 0.75 * fadeIn * fadeOut,
      });

      // 手部跟随满屏纸张翻卷弧线掠过视口右上 -> 左中 -> 退回右上（按视锥体宽度动态缩放，双视口零漂移穿模）
      const sweep = Math.sin(curlProg * Math.PI);
      const handSpanX = Math.max(0.68, computeHandAnchor(_handAnchor).x * 0.56);
      dPos.x = -curlProg * handSpanX + (1 - fadeIn) * 0.85 + (1 - fadeOut) * 0.95;
      dPos.y = sweep * 0.12 - curlProg * 0.14 + (1 - fadeIn) * 0.45 + (1 - fadeOut) * 0.55;
      dPos.z = -sweep * 0.08;
      dRot.y = curlProg * 0.28;
      dRot.z = -sweep * 0.18;
    } else if (r17Seq.kind === 'straighten_tree') {
      // 动作 2：食指拇指压凹云层 -> 扶正树顶星 + 金属星铃细响
      const starW = islandTree?.getTopStarWorldPosition?.(_cloudCenterTmp);
      if (starW) {
        _cloudCenterTmp.set(starW.x, starW.y + 1.15, starW.z);
        const reachK = Math.sin(THREE.MathUtils.clamp(tNorm / 2.2, 0, 1) * Math.PI);
        _fingerWorldTmp.set(starW.x, starW.y + 2.4 - reachK * 2.25, starW.z);
        const cloudOp = THREE.MathUtils.smoothstep(tNorm, 0.0, 0.35) * (1.0 - THREE.MathUtils.smoothstep(tNorm, 2.25, 2.8));
        cloudDentVeil.setCloudState({
          visible: true,
          center: _cloudCenterTmp,
          fingerWorld: _fingerWorldTmp,
          dentActive: reachK,
          opacity: 0.78 * cloudOp,
          warmLamp: 0.55,
        });
      }
      if (tNorm >= 0.95 && !r17Seq.cuesFired.has('tree_straighten')) {
        r17Seq.cuesFired.add('tree_straighten');
        islandTree?.setTreeTilt?.(0);
        window.__fsvAudio?.playStarChime?.();
      }
      const enter = THREE.MathUtils.smoothstep(tNorm, 0.0, 0.45);
      const exit = 1.0 - THREE.MathUtils.smoothstep(tNorm, 2.30, 2.80);
      dPos.x = -0.32 * enter * exit + (1 - enter) * 0.85 + (1 - exit) * 0.85;
      dPos.y = -0.22 * Math.sin(THREE.MathUtils.clamp(tNorm / 2.3, 0, 1) * Math.PI) + (1 - enter) * 0.5 + (1 - exit) * 0.5;
    } else if (r17Seq.kind === 'refuse_close') {
      // 动作 3A：0.5s 拨开 -> 0.4s 顿住 -> 1.8x 迅速缩回并合拢云口、熄灭暖光
      if (tReal >= 0.92 && !r17Seq.cuesFired.has('close_sky_sfx')) {
        r17Seq.cuesFired.add('close_sky_sfx');
        window.__fsvAudio?.playPaperCloseSky?.();
        window.__fsvAudio?.setSkyTurnAudioState?.({ angryQuietSec: r17Seq.angrySec || 30 });
      }
      const openK = tReal < 0.5
        ? THREE.MathUtils.smoothstep(tReal, 0.0, 0.45)
        : (tReal < 0.9 ? 1.0 : Math.max(0, 1.0 - (tReal - 0.9) / 0.36)); // 1.8x 快速合拢
      skyPageCurl.setState({
        visible: openK > 0.01,
        opacity: 0.42 * openK,
        yearFrom: r17Seq.year,
        yearTo: r17Seq.year,
        riftOpen: 0.78 * openK,
        riftWarmth: 0.92 * openK,
      });
      const pullBack = tReal >= 0.9 ? THREE.MathUtils.clamp((tReal - 0.9) / 0.45, 0, 1) : 0;
      const easePull = pullBack * pullBack * (3 - 2 * pullBack);
      dPos.x = easePull * 1.15;
      dPos.y = easePull * 0.75;
      dRot.z = easePull * 0.25;
    } else if (r17Seq.kind === 'reconcile_peek') {
      const k = THREE.MathUtils.smoothstep(tReal, 0.0, 0.65) * (1.0 - THREE.MathUtils.smoothstep(tReal, 1.55, 2.0));
      skyPageCurl.setState({
        visible: k > 0.01,
        opacity: 0.34 * k,
        yearFrom: r17Seq.year,
        yearTo: r17Seq.year,
        riftOpen: 0.42 * k,
        riftWarmth: 0.66 * k,
      });
      dPos.x = (1 - k) * 0.72;
      dPos.y = (1 - k) * 0.42;
    } else if (r17Seq.kind === 'finale_hover') {
      // 有界温柔入画-呼吸-滑出退场（绝不重新盖满全屏天空纸页，也不死锁抽搐）
      const enter = THREE.MathUtils.smoothstep(tReal, 0.0, 0.75);
      const exit = 1.0 - THREE.MathUtils.smoothstep(tReal, Math.max(0.8, r17Seq.duration - 0.95), r17Seq.duration);
      const breath = Math.sin(tReal * 1.15) * 0.024 * enter * exit;
      skyPageCurl.setState({
        visible: false,
        opacity: 0,
        yearFrom: 5,
        yearTo: 5,
        curlProgress: 0,
        riftOpen: 0,
        riftWarmth: 0,
      });
      dPos.x = (1 - enter) * 0.90 + (1 - exit) * 1.05;
      dPos.y = breath + (1 - enter) * 0.45 + (1 - exit) * 0.55;
    } else if (r17Seq.kind === 'finale_close') {
      // 8.0s 全游最慢合书：天空纸面缓缓合拢压暗 + 假雪 8s 同步停雪（1.0 -> 0.0）
      const p = THREE.MathUtils.clamp(tReal / 8.0, 0, 1);
      const easeP = easePageTurn(p);
      onSnowScale?.(Math.max(0, 1.0 - p * 1.05));
      skyPageCurl.setState({
        visible: true,
        opacity: 0.92,
        yearFrom: 5,
        yearTo: 5,
        curlProgress: easeP * 0.92,
        curlRadius: 0.24,
        curlAmplitude: 1.12,
        riftOpen: Math.max(0, 0.65 * (1.0 - p * 1.15)),
        riftWarmth: Math.max(0, 0.85 * (1.0 - p * 1.12)),
        closeDarken: Math.pow(p, 1.25) * 0.92,
      });
      dPos.x = -easeP * 0.55;
      dPos.y = -easeP * 0.25;
      if (tReal >= 7.6 && !r17Seq.cuesFired.has('close_done_audio')) {
        r17Seq.cuesFired.add('close_done_audio');
        window.__fsvAudio?.setSkyTurnAudioState?.({ active: false });
      }
    } else if (r17Seq.kind === 'finale_turn') {
      // 6.0s 第 5 年翻页结局：幅度减半 (0.50) + 页边停留 2s
      const p = THREE.MathUtils.clamp(tReal / 3.6, 0, 1);
      const curlProg = easePageTurn(p);
      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(tReal, 5.4, 6.0);
      skyPageCurl.setState({
        visible: true,
        opacity: 0.86 * fadeOut,
        yearFrom: 5,
        yearTo: 5,
        curlProgress: curlProg,
        curlRadius: 0.22,
        curlAmplitude: 0.50, // 半幅翻卷
        riftOpen: 0.42 * fadeOut,
        riftWarmth: 0.64 * fadeOut,
      });
      dPos.x = -curlProg * 0.34 + (1 - fadeOut) * 0.85;
      dPos.y = (1 - fadeOut) * 0.45;
      if (tReal >= 5.3 && !r17Seq.cuesFired.has('fturn_restore')) {
        r17Seq.cuesFired.add('fturn_restore');
        window.__fsvAudio?.setSkyTurnAudioState?.({ active: false });
      }
    } else if (r17Seq.kind === 'tap_paper') {
      // 动作 5：精确 0.25s / 0.50s / 1.00s 三次敲击涟漪 + 星点微震复原
      const tapTimes = [0.25, 0.50, 1.00];
      const tapStrengths = [1.0, 0.92, 0.78];
      for (let i = 0; i < 3; i++) {
        const key = `tap_hit_${i}`;
        if (tReal >= tapTimes[i] && !r17Seq.cuesFired.has(key)) {
          r17Seq.cuesFired.add(key);
          skyPageCurl.triggerTapRipple(0.80 - i * 0.012, 0.80, tapStrengths[i]);
          window.__fsvAudio?.playPaperTap?.(i);
        }
      }
      const enter = THREE.MathUtils.smoothstep(tReal, 0.0, 0.16);
      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(tReal, 1.75, 2.20);
      skyPageCurl.setState({
        visible: true,
        opacity: 0.62 * enter * fadeOut,
        yearFrom: r17Seq.year,
        yearTo: r17Seq.year,
        riftOpen: 0.24 * enter * fadeOut,
        riftWarmth: 0.44 * enter * fadeOut,
      });
      dPos.x = (1 - enter) * 0.65 + (1 - fadeOut) * 0.85;
      dPos.y = (1 - enter) * 0.35 + (1 - fadeOut) * 0.45;
    }

    if (r17Seq.elapsed >= r17Seq.duration) {
      const keepStoppedSnow = r17Seq.kind === 'finale_close';
      finishR17Sequence({ restoreSnow: !keepStoppedSnow, completed: true });
      if (handRoot) {
        handRoot.visible = false;
        handPhase = 'hidden';
        handVisibleTimer = 0;
        activeProceduralGesture = null;
      }
      if (pendingHandLod && pendingHandLod !== handLoadedLod) {
        const nextLod = pendingHandLod;
        pendingHandLod = null;
        ensureHandMounted(nextLod);
      }
      return null;
    }
    return { dPos, dRot };
  }

  async function playLinaHandCue(actionName = 'lina_hand_enter_hover', durationSec = 5.5, { followWithIdle = false } = {}) {
    if (r17Seq.active) finishR17Sequence();
    const tok = ++handCueToken;
    const ok = await ensureHandMounted();
    if (!ok || !handRoot || tok !== handCueToken) return false;
    applyHandAgingTier(storyEngine?.getState?.()?.year || 1);
    handRoot.visible = true;
    const isProcedural = PROCEDURAL_GESTURES.includes(actionName);
    activeProceduralGesture = isProcedural ? actionName : null;
    proceduralElapsed = 0;
    hesitateRetreatK = 0;

    if (handPhase === 'hidden' || handPhase === 'exiting') {
      handPhase = 'entering';
      handPhaseT = 0;
      _smoothProc.dx = _smoothProc.dy = _smoothProc.dz = 0;
      _smoothProc.rx = _smoothProc.ry = _smoothProc.rz = 0;
    }
    handVisibleTimer = Math.max(1.2, durationSec);
    handActiveAction = actionName;
    handFollowIdle = !!followWithIdle;
    handIdleSwitched = false;

    const baseClipName = isProcedural
      ? (actionName === 'lina_hand_hesitate'
          ? 'lina_hand_touch_pause'
          : (actionName === 'lina_hand_tap_fingers' ? 'lina_hand_enter_hover' : 'lina_hand_tremble_idle'))
      : actionName;
    const act = handActions[baseClipName] || handActions.lina_hand_enter_hover || Object.values(handActions)[0];
    if (act && handMixer) {
      handMixer.stopAllAction();
      handMixer.timeScale = getYearSpeedScale(storyEngine?.getState?.()?.year || lastAppliedHandYear || 1);
      act.reset();
      // 仅真正无缝循环的 idle 轨启用 LoopRepeat，非循环 clip（touch_pause / enter_hover 等）保持 LoopOnce + clampWhenFinished，杜绝播完硬跳回第 0 帧抽搐
      const isLoop = baseClipName === 'lina_hand_tremble_idle';
      act.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
      act.clampWhenFinished = !isLoop;
      act.fadeIn(0.28).play();
      handCurrentClipAction = act;
    }
    if (handRoot) {
      handRoot.rotation.set(HAND_BASE_ROT.x, HAND_BASE_ROT.y, HAND_BASE_ROT.z);
    }
    try {
      const rustleVol = actionName === 'lina_hand_turn_page'
        ? 1.15
        : (actionName === 'lina_hand_withdraw' ? 0.45 : (actionName === 'lina_hand_tap_fingers' ? 0.35 : 0.72));
      window.__fsvAudio?.playPaperRustle?.(rustleVol);
    } catch (_) {}
    return true;
  }

  async function flashEliasHand(durationSec = 2.2) {
    const ok = await ensureHandMounted();
    if (!ok || !eliasFpHand) return;
    eliasFpHand.visible = true;
    eliasHandTimer = Math.max(eliasHandTimer, durationSec);
  }

  // ── 4. 年份 1-5 山谷老化同步（无重复重模，靠材质/显隐/缩放联动）──────────────
  function applyYearAging(year = 1) {
    const y = Math.max(1, Math.min(5, Number(year) || 1));
    const cfg = STORY_YEARS[y];
    if (!cfg) return;
    applyHandAgingTier(y);

    // 桥尽头纸边自第 3 年起显露
    if (bridgePageObj) {
      bridgePageObj.visible = y >= 3 || storyEngine?.getState?.()?.phase === 'truth';
    }
    // 远山折痕真相后常驻淡淡显现
    if (ridgeCreaseObj && storyEngine?.getState?.()?.phase === 'truth') {
      ridgeCreaseObj.visible = true;
      ridgeCreaseObj.traverse((o) => { if (o.isMesh && o.material) o.material.opacity = 0.22; });
    }
    // 同步现有雪人围巾褪色（不破坏现有模型结构）
    if (islandSnowman?.root) {
      islandSnowman.root.traverse((o) => {
        if (o.isMesh && /scarf/i.test(o.name || '') && o.material?.color) {
          o.material.color.setHex(cfg.snowmanScarfHex);
        }
      });
    }
  }

  // ── 5. 触发事件：折痕显现 / 翻页风暴 / 天空裂缝 / 桥边震颤 ────────────────────
  async function revealRidgeCrease(sec = 3.5) {
    await ensureCoreMounted();
    if (!ridgeCreaseObj) return;
    ridgeCreaseObj.visible = true;
    ridgeRevealTimer = Math.max(ridgeRevealTimer, sec);
  }

  async function triggerBridgeEdgeFeedback(kind = 'curl') {
    await ensureCoreMounted();
    if (bridgePageObj) bridgePageObj.visible = true;
    if (kind === 'curl') {
      bridgeCurlPulse = 2.6;
    } else if (kind === 'confetti') {
      spawnPaperConfetti(bridgeMidPos || camera.position, lowSpec ? 110 : 240, 2.8);
    } else if (kind === 'crease') {
      revealRidgeCrease(3.8);
    }
  }

  async function triggerPageTurnStorm({ playHand = true } = {}) {
    const startTok = handCueToken;
    await ensureCoreMounted();
    pageStormTimer = 2.6;
    if (pageStormObj) pageStormObj.visible = true;
    spawnPaperConfetti(camera.position, lowSpec ? 180 : 380, 6.0);
    // 若在异步加载期间已有更新的剧情手部动作（如 touch_pause / straighten_tree）入队，绝不覆盖抢占
    if (playHand && handCueToken === startTok) {
      playLinaHandCue('lina_hand_turn_page', 4.6);
    }
  }

  async function triggerTruthVisuals() {
    await ensureCoreMounted();
    skyRiftTarget = 1.0;
    bridgeSplitTarget = 1.0;
    if (skyRiftObj) skyRiftObj.visible = true;
    if (bridgePageObj) bridgePageObj.visible = true;
    revealRidgeCrease(999);
    playLinaHandCue('lina_hand_enter_hover', 7.5, { followWithIdle: true });
  }

  // ── 6. 独立轻量书外房间 3D 尾声视口（延迟加载 story_room.glb · 电影级终幕 UI）──
  let outerRoomStop = null;

  async function openOuterRoomEpilogue({ choice = 'close_book', subtitle = '', onDone = null } = {}) {
    if (outerRoomStop) outerRoomStop();
    const gltf = await loadBundle('story_room');

    if (!document.getElementById('fsv-outer-room-style')) {
      const stEl = document.createElement('style');
      stEl.id = 'fsv-outer-room-style';
      stEl.textContent = `
        #fsv-outer-room-modal {
          position: fixed; inset: 0; z-index: 178; background: #070a12;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          opacity: 0; transition: opacity 0.72s ease; overflow: hidden;
          font-family: var(--font-serif, "Songti SC", "Noto Serif SC", Georgia, serif);
        }
        #fsv-outer-room-canvas { width: 100%; height: 100%; display: block; }
        .fsv-ep-vignette {
          position: fixed; inset: 0; pointer-events: none;
          background:
            linear-gradient(180deg, rgba(6, 9, 17, 0.78) 0%, rgba(6, 9, 17, 0.14) 22%, rgba(6, 9, 17, 0.0) 45%, rgba(6, 9, 17, 0.16) 72%, rgba(5, 8, 15, 0.86) 100%),
            radial-gradient(ellipse at 50% 48%, rgba(0, 0, 0, 0) 48%, rgba(4, 7, 14, 0.58) 100%);
        }
        .fsv-ep-header {
          position: fixed; top: clamp(20px, 4vh, 38px); left: 50%; transform: translateX(-50%);
          width: min(680px, 90vw); text-align: center; pointer-events: none;
          color: #f6ecd8; animation: fsvEpFadeDown 0.9s ease forwards;
        }
        .fsv-ep-kicker {
          display: inline-flex; align-items: center; gap: 14px;
          font-size: 11px; letter-spacing: 0.18em; color: rgba(243, 236, 224, 0.88);
        }
        .fsv-ep-kicker::before, .fsv-ep-kicker::after {
          content: ""; width: 28px; height: 1px;
          background: linear-gradient(90deg, transparent, rgba(232, 194, 128, 0.55));
        }
        .fsv-ep-kicker::after {
          background: linear-gradient(90deg, rgba(232, 194, 128, 0.55), transparent);
        }
        .fsv-ep-title {
          margin-top: 10px; font-size: clamp(18px, 2.5vw, 24px); font-weight: 400;
          letter-spacing: 0.16em; line-height: 1.48; color: #fff8ea;
          text-shadow: 0 2px 18px rgba(0, 0, 0, 0.72);
        }
        .fsv-ep-subline {
          margin-top: 6px; font-size: 12px; letter-spacing: 0.22em;
          color: rgba(218, 206, 186, 0.66);
        }
        .fsv-ep-footer {
          position: fixed; bottom: clamp(22px, 4.2vh, 42px); left: 50%; transform: translateX(-50%);
          width: min(760px, 92vw); display: flex; flex-direction: column; align-items: center; gap: 18px;
          pointer-events: none;
        }
        #fsv-outer-snow-msg {
          max-width: min(560px, 88vw); min-height: 24px;
          padding: 0 12px; text-align: center; pointer-events: none;
          color: rgba(248, 240, 224, 0.95); font-size: clamp(13.5px, 1.7vw, 15.5px);
          line-height: 1.9; letter-spacing: 0.08em;
          text-shadow: 0 2px 16px rgba(0, 0, 0, 0.92), 0 0 26px rgba(6, 10, 20, 0.85);
          opacity: 0; transform: translateY(6px);
          transition: opacity 0.45s ease, transform 0.45s ease;
        }
        #fsv-outer-snow-msg.is-shown { opacity: 1; transform: translateY(0); }
        .fsv-ep-actions {
          display: flex; align-items: center; justify-content: center; gap: 28px; flex-wrap: wrap;
          pointer-events: auto;
        }
        .fsv-ep-btn {
          position: relative; background: transparent; border: none; padding: 8px 6px 10px;
          color: #f6ead4; font-family: inherit; font-size: 14px; letter-spacing: 0.22em;
          cursor: pointer; transition: color 0.24s ease, transform 0.24s ease;
        }
        .fsv-ep-btn::after {
          content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px;
          background: linear-gradient(90deg, transparent, rgba(232, 194, 128, 0.72), transparent);
          transition: opacity 0.24s ease, transform 0.24s ease;
        }
        .fsv-ep-btn:hover { color: #f4d394; transform: translateY(-1px); }
        .fsv-ep-btn:hover::after { background: linear-gradient(90deg, transparent, #f4d394, transparent); }
        .fsv-ep-btn--primary {
          padding: 9px 22px 10px;
          border-top: 1px solid rgba(232, 194, 128, 0.32);
          border-bottom: 1px solid rgba(232, 194, 128, 0.68);
          background: linear-gradient(180deg, rgba(232, 194, 128, 0.08), rgba(232, 194, 128, 0.02));
          color: #fff6e4;
        }
        .fsv-ep-btn--primary::after { display: none; }
        .fsv-ep-btn--primary:hover {
          border-top-color: rgba(244, 211, 148, 0.65);
          border-bottom-color: #f4d394;
          background: linear-gradient(180deg, rgba(232, 194, 128, 0.16), rgba(232, 194, 128, 0.04));
        }
        .fsv-ep-btn--ghost { color: rgba(226, 218, 204, 0.74); font-size: 13px; }
        .fsv-ep-btn--ghost::after {
          background: linear-gradient(90deg, transparent, rgba(226, 218, 204, 0.34), transparent);
        }
        .fsv-ep-colophon {
          position: fixed; left: 26px; bottom: 20px; pointer-events: none;
          font-size: 11px; letter-spacing: 0.22em; color: rgba(226, 212, 186, 0.42);
        }
        .fsv-ep-yearmark {
          position: fixed; right: 26px; bottom: 20px; pointer-events: none;
          font-family: Georgia, "Times New Roman", serif; font-style: italic;
          font-size: 12px; letter-spacing: 0.10em; color: rgba(232, 194, 128, 0.46);
        }
        .fsv-ep-dedication {
          position: fixed; right: 26px; bottom: 44px; max-width: min(320px, 42vw);
          text-align: right; pointer-events: none;
          padding-top: 8px; border-top: 1px solid rgba(232, 194, 128, 0.24);
          color: rgba(246, 232, 204, 0.78);
        }
        .fsv-ep-dedication-head {
          font-size: 11px; letter-spacing: 0.18em; color: rgba(236, 200, 134, 0.88);
        }
        .fsv-ep-dedication-note {
          margin-top: 4px; font-size: 12px; line-height: 1.65; letter-spacing: 0.06em;
          color: rgba(244, 236, 220, 0.76);
        }
        @keyframes fsvEpFadeDown {
          from { opacity: 0; transform: translate(-50%, -8px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
        @media (max-height: 460px) {
          .fsv-ep-header { top: 12px; }
          .fsv-ep-title { font-size: 16px; margin-top: 4px; }
          .fsv-ep-subline, .fsv-ep-colophon, .fsv-ep-yearmark, .fsv-ep-dedication { display: none; }
          .fsv-ep-footer { bottom: 12px; gap: 10px; }
        }
      `;
      document.head.appendChild(stEl);
    }

    const overlay = document.createElement('div');
    overlay.id = 'fsv-outer-room-modal';
    const isClose = choice === 'close_book';
    if (isClose) {
      // 合书后清晨融雪尾声：《Aqua》截开头淡出，最后只剩清晨环境声
      window.__fsvAudio?.playEndingCue?.('close_book_melt');
    }
    overlay.innerHTML = `
      <canvas id="fsv-outer-room-canvas"></canvas>
      <div class="fsv-ep-vignette"></div>
      <div class="fsv-ep-header">
        <div class="fsv-ep-kicker">终幕 · 书外 · 八十四岁的圣诞夜</div>
        <div class="fsv-ep-title">${subtitle || (isClose ? '台灯熄灭，窗外真雪落了下来' : '台灯还亮着，她又翻开一页')}</div>
        <div class="fsv-ep-subline">${isClose ? '十二点整的晨曦越过木桥，书脊轻轻合拢' : '雪夜仍停在二十三点四十七分，风从纸页间吹过'}</div>
      </div>
      <div class="fsv-ep-footer">
        <div id="fsv-outer-snow-msg"></div>
        <div class="fsv-ep-actions">
          <button type="button" id="fsv-catch-snow-btn" class="fsv-ep-btn fsv-ep-btn--primary">伸手接一片雪</button>
          <button type="button" id="fsv-outer-room-close" class="fsv-ep-btn fsv-ep-btn--ghost">重回初雪山谷</button>
        </div>
      </div>
      <div class="fsv-ep-colophon">致一夜后的你 · 初雪山谷</div>
      <div class="fsv-ep-yearmark">${isClose ? 'Elias · 回头也是路' : '1965 — 2025 · 又一夜'}</div>
    `;
    const ded = readDedicationParams();
    if (ded) {
      const dedEl = document.createElement('div');
      dedEl.className = 'fsv-ep-dedication';
      const head = document.createElement('div');
      head.className = 'fsv-ep-dedication-head';
      const headParts = [];
      if (ded.to) headParts.push(`致 ${ded.to}`);
      if (ded.from) headParts.push(`来自 ${ded.from}`);
      head.textContent = headParts.join(' · ') || '冬夜赠言';
      dedEl.appendChild(head);
      if (ded.note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'fsv-ep-dedication-note';
        noteEl.textContent = ded.note;
        dedEl.appendChild(noteEl);
      }
      overlay.appendChild(dedEl);
    }
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });

    const canvas = overlay.querySelector('#fsv-outer-room-canvas');
    const msgEl = overlay.querySelector('#fsv-outer-snow-msg');
    let subRenderer = null;
    let rafId = 0;

    if (gltf && canvas) {
      subRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      subRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowSpec ? 2.0 : 2.25));
      subRenderer.setSize(window.innerWidth, window.innerHeight, false);
      subRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      subRenderer.toneMappingExposure = 1.08;

      const subScene = new THREE.Scene();
      subScene.background = new THREE.Color(0x0c111d);
      subScene.fog = new THREE.Fog(0x0c111d, 3.0, 9.5);

      const subCam = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 30);
      subCam.position.set(0.58, 1.46, 1.72);
      subCam.lookAt(0.0, 0.90, -0.35);

      const roomClone = gltf.scene.clone(true);
      subScene.add(roomClone);

      // 唯一暖光台灯动态灯 + 柔和半球环境光与窗外冷蓝月光补光（无动态阴影开销，衬托 2K PBR 法线与木纹质感）
      subScene.add(new THREE.HemisphereLight(0x7ca0d0, 0x3a2416, 0.72));
      const moonFill = new THREE.DirectionalLight(0x88b4e8, 0.58);
      moonFill.position.set(1.35, 1.85, -1.25);
      subScene.add(moonFill);
      const lampLight = new THREE.PointLight(0xffb45c, 4.6, 7.2, 1.55);
      lampLight.position.set(-0.48, 1.12, -0.50);
      subScene.add(lampLight);

      // 窗外真实降雪（快、乱、落地透明度衰减融化，≤ 260 粒子）
      const rsCount = lowSpec ? 140 : 260;
      const rsPos = new Float32Array(rsCount * 3);
      for (let i = 0; i < rsCount; i++) {
        rsPos[i * 3] = 0.15 + Math.random() * 1.05;
        rsPos[i * 3 + 1] = 0.92 + Math.random() * 1.25;
        rsPos[i * 3 + 2] = -0.82 - Math.random() * 0.55;
      }
      const rsGeo = new THREE.BufferGeometry();
      rsGeo.setAttribute('position', new THREE.BufferAttribute(rsPos, 3));
      const rsMat = new THREE.PointsMaterial({ color: 0xe6f2ff, size: 0.024, transparent: true, opacity: 0.85 });
      const realSnow = new THREE.Points(rsGeo, rsMat);
      subScene.add(realSnow);

      let tStart = performance.now();
      const tickSub = (now) => {
        rafId = requestAnimationFrame(tickSub);
        const sec = (now - tStart) * 0.001;
        // 缓慢情感推镜
        subCam.position.x = 0.58 - Math.min(0.28, sec * 0.025);
        subCam.position.z = 1.72 - Math.min(0.32, sec * 0.028);
        subCam.lookAt(0.0, 0.90, -0.35);
        // 合书结局：4s 后暖光台灯柔和熄灭；再翻一页：台灯保持温暖微颤
        if (choice === 'close_book') {
          const dim = Math.max(0.25, 1.0 - Math.max(0, sec - 3.2) * 0.22);
          lampLight.intensity = 4.2 * dim;
        } else {
          lampLight.intensity = 4.0 + Math.sin(sec * 2.4) * 0.25;
        }
        const pa = rsGeo.attributes.position.array;
        for (let i = 0; i < rsCount; i++) {
          pa[i * 3 + 1] -= 0.012 + (i % 5) * 0.0025;
          pa[i * 3] += Math.sin(sec * 1.8 + i) * 0.0022;
          if (pa[i * 3 + 1] < 0.92) {
            pa[i * 3 + 1] = 2.15;
            pa[i * 3] = 0.15 + Math.random() * 1.05;
          }
        }
        rsGeo.attributes.position.needsUpdate = true;
        subRenderer.render(subScene, subCam);
      };
      rafId = requestAnimationFrame(tickSub);
    }

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try { subRenderer?.dispose?.(); } catch (_) {}
      overlay.remove();
      outerRoomStop = null;
      onDone?.();
    };
    outerRoomStop = cleanup;

    overlay.querySelector('#fsv-catch-snow-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      flashEliasHand(2.5);
      msgEl.textContent = choice === 'close_book'
        ? '雪片落在他年轻的掌心里，第一次慢慢化成了水。微凉，是真的雪。'
        : '雪片停在他掌心里，一整分钟都没有化。外面的人还在翻着这一页。';
      msgEl.classList.add('is-shown');
      try { if (storyEngine?.getState?.()?.hapticsEnabled) navigator.vibrate?.(18); } catch (_) {}
    });
    overlay.querySelector('#fsv-outer-room-close').addEventListener('click', (e) => {
      e.stopPropagation();
      cleanup();
    });
  }

  // ── 7. 主循环轻量更新（无激活效果时几乎 0 开销）─────────────────────────────
  function update(dt, elapsed, { playerPos = null, indoor = false, telescopeActive = false } = {}) {
    const st = storyEngine?.getState?.();

    // 5 处关键剧情点暖金星标远景轻引导（全程陪伴新手漫游，走近 < 2.6m 优雅淡出，绝不遮挡模型近景）
    const hideBeacons = !!telescopeActive;
    starBeaconGroup.visible = !hideBeacons;
    if (!hideBeacons) {
      for (const b of starBeacons) {
        const matchEnv = b.def.indoorOnly ? !!indoor : !indoor;
        if (!matchEnv || !playerPos || !b.def.resolvePos(_tmpStarVec)) {
          b.sprite.visible = false;
          b.lastOpacity = 0;
          continue;
        }
        const bob = Math.sin(elapsed * 1.9 + b.def.phase) * 0.08;
        b.sprite.position.set(_tmpStarVec.x, _tmpStarVec.y + bob, _tmpStarVec.z);
        const dist = Math.hypot(
          _tmpStarVec.x - playerPos.x,
          _tmpStarVec.y - playerPos.y,
          _tmpStarVec.z - playerPos.z,
        );
        b.lastDist = dist;
        const nearFadeStart = b.def.indoorOnly ? 1.8 : 2.6;
        const nearFadeEnd = b.def.indoorOnly ? 3.2 : 5.2;
        const farFadeStart = b.def.indoorOnly ? 9.5 : 80.0;
        const farFadeEnd = b.def.indoorOnly ? 14.0 : 135.0;
        const nearK = THREE.MathUtils.smoothstep(dist, nearFadeStart, nearFadeEnd);
        const farK = 1.0 - THREE.MathUtils.smoothstep(dist, farFadeStart, farFadeEnd);
        const breathe = 0.76 + Math.sin(elapsed * 2.4 + b.def.phase) * 0.22;
        const op = nearK * farK * breathe * 0.84;
        b.lastOpacity = op;
        b.sprite.visible = op > 0.015;
        if (b.sprite.visible) {
          b.mat.opacity = op;
          const distScale = b.def.indoorOnly
            ? b.def.baseScale
            : b.def.baseScale * THREE.MathUtils.clamp(0.9 + dist * 0.028, 0.9, 2.35);
          b.sprite.scale.set(distScale, distScale, 1);
        }
      }
    }

    if (!st || !st.enabled) {
      paperGrainDecal.visible = false;
      lanternLight.visible = false;
      if (bridgeAnchorGroup) bridgeAnchorGroup.visible = false;
      if (fpLanternRoot) fpLanternRoot.visible = false;
      return;
    }

    // 桥头空钩、断绳与黄铜提灯延迟挂载（零首屏阻塞：首帧稳定 1.2s 后或触发提灯/合书时加载）
    if (!bridgeLanternLoaded && !bridgeLanternLoading && (elapsed >= 1.2 || st.lanternHeld || st.endingChoice === 'close_book')) {
      if (!bridgeLanternDeferredTriggered) {
        bridgeLanternDeferredTriggered = true;
        ensureBridgeLanternMounted();
      }
    }

    // 提灯动态状态联动（零新增动态灯！全程复用唯一 lanternLight）
    const showHeldLantern = !!st.lanternHeld && !indoor && !!playerPos;
    const showHangingLantern = st.endingChoice === 'close_book' && !showHeldLantern;

    if (bridgeAnchorGroup) {
      bridgeAnchorGroup.visible = !indoor;
    }
    if (bridgeHangingPivot) {
      bridgeHangingPivot.visible = showHangingLantern && !indoor;
      if (bridgeHangingPivot.visible) {
        // 合书结局：铜灯挂回桥头空钩，随山谷微风轻摆、灯罩柔和明灭
        bridgeHangingPivot.rotation.z = Math.sin(elapsed * 1.35) * 0.055 + Math.sin(elapsed * 2.9) * 0.015;
        bridgeHangingPivot.rotation.x = Math.cos(elapsed * 1.05) * 0.032;
        const glowPulse = 2.15 + Math.sin(elapsed * 3.1) * 0.24;
        for (const m of bridgeHangingGlowMats) m.emissiveIntensity = glowPulse;
      }
    }
    if (fpLanternRoot) {
      fpLanternRoot.visible = showHeldLantern;
      if (showHeldLantern) {
        // 第一人称右下角手持轻晃（柔和不遮挡视野与准星）
        const swayX = Math.sin(elapsed * 1.7) * 0.012;
        const swayY = Math.cos(elapsed * 3.4) * 0.008;
        fpLanternRoot.position.set(0.30 + swayX, -0.19 + swayY, -0.56);
        fpLanternRoot.rotation.set(
          0.04 + Math.sin(elapsed * 2.1) * 0.024,
          -0.32 + Math.cos(elapsed * 1.4) * 0.018,
          0.03 + Math.sin(elapsed * 1.7) * 0.035,
        );
        const heldPulse = 2.35 + Math.sin(elapsed * 4.2) * 0.28;
        for (const m of fpLanternGlowMats) m.emissiveIntensity = heldPulse;
      }
    }

    // 提灯纸纹贴花跟随玩家（仅手持提灯且室外显示）；合书挂回空钩时复用 lanternLight 暖照桥头
    paperGrainDecal.visible = showHeldLantern;
    if (showHeldLantern) {
      lanternLight.visible = true;
      paperGrainDecal.position.set(playerPos.x, Math.max(0.06, playerPos.y - 1.56), playerPos.z);
      paperGrainMat.opacity = 0.58 + Math.sin(elapsed * 2.4) * 0.08;
      lanternLight.position.set(playerPos.x, playerPos.y + 0.12, playerPos.z);
      lanternLight.intensity = 2.6 + Math.sin(elapsed * 4.2) * 0.25;
    } else if (showHangingLantern && !indoor && bridgeLanternLoaded) {
      lanternLight.visible = true;
      lanternLight.position.copy(bridgeHangingLightPos);
      lanternLight.intensity = 2.15 + Math.sin(elapsed * 3.1) * 0.20;
    } else {
      lanternLight.visible = false;
    }

    // 远山折痕显现（望远镜开启或触发显现）
    if (ridgeCreaseObj) {
      if (telescopeActive && ridgeRevealTimer < 0.2) ridgeRevealTimer = 3.0;
      if (ridgeRevealTimer > 0) {
        if (ridgeRevealTimer < 900) ridgeRevealTimer = Math.max(0, ridgeRevealTimer - dt);
        const op = st.phase === 'truth' ? 0.24 : Math.min(0.35, ridgeRevealTimer * 0.16);
        ridgeCreaseObj.visible = op > 0.01;
        ridgeCreaseObj.traverse((o) => { if (o.isMesh && o.material) o.material.opacity = op; });
      }
    }

    // 桥尽头页边轻颤与裂开
    if (bridgePageObj && bridgePageObj.visible) {
      if (bridgeCurlPulse > 0) {
        bridgeCurlPulse = Math.max(0, bridgeCurlPulse - dt);
        bridgePageObj.rotation.z = Math.sin(elapsed * 6.5) * 0.026 * Math.min(1, bridgeCurlPulse);
      } else {
        bridgePageObj.rotation.z = Math.sin(elapsed * 2.6) * 0.008;
      }
      if (bridgeSplitTarget > 0) {
        bridgePageObj.scale.x = THREE.MathUtils.lerp(bridgePageObj.scale.x, 1.08, Math.min(1, dt * 1.5));
      }
    }

    // 天空裂缝展开（2.5s 缓出）
    if (skyRiftObj && skyRiftTarget > 0) {
      skyRiftProgress = Math.min(1, skyRiftProgress + dt / 2.5);
      const ease = 1 - Math.pow(1 - skyRiftProgress, 3);
      skyRiftObj.scale.x = Math.max(0.01, ease * 1.8);
      skyRiftObj.visible = !indoor;
    }

    // 翻页风暴大书页掠过天空
    if (pageStormObj && pageStormTimer > 0) {
      pageStormTimer = Math.max(0, pageStormTimer - dt);
      const u = 1.0 - pageStormTimer / 2.6;
      pageStormObj.position.set(
        (playerPos?.x ?? 0) - 6.0,
        (playerPos?.y ?? 2.0) + 5.5,
        (playerPos?.z ?? 0) - 8.0,
      );
      pageStormObj.rotation.y = -Math.PI * u;
      pageStormObj.visible = pageStormTimer > 0.02;
    }

    // 室内安全隔离：进入木屋后立刻收起室外天空纸页与莉娜巨手，避免穿入室内贴脸
    if (indoor) {
      if (r17Seq.active) {
        finishR17Sequence({ restoreSnow: r17Seq.kind !== 'finale_close' });
      } else {
        skyPageCurl.setState({ visible: false, opacity: 0 });
      }
      if (handRoot?.visible) {
        handRoot.visible = false;
        handPhase = 'hidden';
        handVisibleTimer = 0;
      }
    }

    // Round 17 演出导演每帧驱动（天空 32x18 翻卷 / 云层凹痕 / 5 大动作时间轴）
    const r17Override = indoor ? null : updateR17Director(dt, elapsed);

    // 莉娜之手平滑入画 -> 停留/微颤交叉淡入 + Round 14B 程序化手势 + Round 17 5大演出 + 温和老年呼吸微颤
    if (!indoor && handMixer && handRoot?.visible) {
      handMixer.update(dt);
      computeHandAnchor(_handAnchor);
      proceduralElapsed += dt;

      // 第 5 年老年手极柔和低频微颤（1.5 Hz + 2.1 Hz × 0.72px，消除 30fps 采样频闪导致的生硬抽搐感）
      let yr5TremX = 0;
      let yr5TremY = 0;
      const curStoryYear = r17Seq.active ? r17Seq.year : (storyEngine?.getState?.()?.year || lastAppliedHandYear || 1);
      if (curStoryYear >= 5) {
        const fovRad = THREE.MathUtils.degToRad(camera?.fov || 55);
        const vpH = Math.max(320, typeof window !== 'undefined' ? window.innerHeight : 720);
        const worldPerPx = (2 * Math.tan(fovRad * 0.5) * Math.abs(_handAnchor.z || 2.24)) / vpH;
        const amp = 0.72 * worldPerPx;
        yr5TremX = (Math.sin(elapsed * Math.PI * 2 * 1.5) * 0.65 + Math.sin(elapsed * Math.PI * 2 * 2.1 + 1.1) * 0.35) * amp;
        yr5TremY = (Math.cos(elapsed * Math.PI * 2 * 1.7 + 0.85) * 0.65 + Math.sin(elapsed * Math.PI * 2 * 1.2) * 0.35) * amp * 0.8;
      }

      if (r17Override) {
        handRoot.position.set(
          _handAnchor.x + r17Override.dPos.x + yr5TremX,
          _handAnchor.y + r17Override.dPos.y + yr5TremY,
          _handAnchor.z + r17Override.dPos.z,
        );
        handRoot.rotation.set(
          HAND_BASE_ROT.x + r17Override.dRot.x,
          HAND_BASE_ROT.y + r17Override.dRot.y,
          HAND_BASE_ROT.z + r17Override.dRot.z,
        );
      } else {

      // 玩家步速感知（供 lina_hand_hesitate 响应：玩家靠近/移动时手略微退缩，停步时轻探半寸）
      let playerStepSpeed = 0;
      if (playerPos) {
        if (lastHandPlayerX !== null && lastHandPlayerZ !== null) {
          playerStepSpeed = Math.hypot(playerPos.x - lastHandPlayerX, playerPos.z - lastHandPlayerZ) / Math.max(0.008, dt);
        }
        lastHandPlayerX = playerPos.x;
        lastHandPlayerZ = playerPos.z;
      }

      let procDx = 0, procDy = 0, procDz = 0;
      let procRx = 0, procRy = 0, procRz = 0;
      if (activeProceduralGesture === 'lina_hand_tap_fingers') {
        // 桌面/门框轻叩三下微节奏（每 1.35s 一组三连轻叩）
        const cyc = proceduralElapsed % 1.35;
        let tap = 0;
        for (let k = 0; k < 3; k++) {
          const u = (cyc - k * 0.24) / 0.16;
          if (u >= 0 && u <= 1) tap = Math.max(tap, Math.sin(u * Math.PI));
        }
        procDy = -tap * 0.048;
        procRx = tap * 0.095;
        procRz = -tap * 0.032;
      } else if (activeProceduralGesture === 'lina_hand_withdraw') {
        // 第 2 年拒绝：干脆向后上方缩回并微转手腕退远
        const k = Math.min(1, proceduralElapsed / 0.95);
        const ease = 1 - Math.pow(1 - k, 3);
        procDx = ease * 0.42;
        procDy = ease * 0.28;
        procDz = ease * 0.16;
        procRy = -ease * 0.22;
        procRz = ease * 0.18;
      } else if (activeProceduralGesture === 'lina_hand_hesitate') {
        // 第 3-4 年犹豫悬停：柔和双频微颤 + 玩家移动时退后、停步时轻探（降频防低帧频闪）
        const targetRetreat = playerStepSpeed > 0.65 ? 1.0 : 0.0;
        hesitateRetreatK = THREE.MathUtils.lerp(hesitateRetreatK, targetRetreat, 1 - Math.exp(-dt * 3.2));
        const trem = Math.sin(elapsed * 3.6) * 0.005 + Math.cos(elapsed * 5.1) * 0.003;
        procDx = hesitateRetreatK * 0.24 + trem;
        procDy = hesitateRetreatK * 0.15 + Math.sin(elapsed * 1.8) * 0.014;
        procDz = (hesitateRetreatK - 0.35) * 0.14;
        procRx = -hesitateRetreatK * 0.08 + Math.sin(elapsed * 2.5) * 0.018;
        procRz = hesitateRetreatK * 0.10 + trem * 1.1;
      }

      // 连续平滑程序化位姿偏移，消除动作切入 idle 或手势结束时的单帧瞬跳
      const procAlpha = 1 - Math.exp(-dt * 8.5);
      _smoothProc.dx += (procDx - _smoothProc.dx) * procAlpha;
      _smoothProc.dy += (procDy - _smoothProc.dy) * procAlpha;
      _smoothProc.dz += (procDz - _smoothProc.dz) * procAlpha;
      _smoothProc.rx += (procRx - _smoothProc.rx) * procAlpha;
      _smoothProc.ry += (procRy - _smoothProc.ry) * procAlpha;
      _smoothProc.rz += (procRz - _smoothProc.rz) * procAlpha;
      procDx = _smoothProc.dx; procDy = _smoothProc.dy; procDz = _smoothProc.dz;
      procRx = _smoothProc.rx; procRy = _smoothProc.ry; procRz = _smoothProc.rz;

      if (handPhase === 'entering') {
        handPhaseT = Math.min(1, handPhaseT + dt / HAND_ENTER_DUR);
        const easeOut = 1 - Math.pow(1 - handPhaseT, 3);
        const offMul = 1 - easeOut;
        handRoot.position.set(
          _handAnchor.x + HAND_OFFSCREEN_DELTA.x * offMul + procDx * easeOut + yr5TremX,
          _handAnchor.y + HAND_OFFSCREEN_DELTA.y * offMul + procDy * easeOut + yr5TremY,
          _handAnchor.z + HAND_OFFSCREEN_DELTA.z * offMul + procDz * easeOut,
        );
        handRoot.rotation.set(
          HAND_BASE_ROT.x + procRx * easeOut,
          HAND_BASE_ROT.y + procRy * easeOut,
          HAND_BASE_ROT.z + procRz * easeOut,
        );
        if (handPhaseT >= 1) {
          handPhase = 'holding';
          handPhaseT = 0;
        }
      } else if (handPhase === 'holding') {
        const swayY = Math.sin(elapsed * 1.45) * 0.012;
        const swayX = Math.cos(elapsed * 1.1) * 0.008;
        handRoot.position.set(_handAnchor.x + swayX + procDx + yr5TremX, _handAnchor.y + swayY + procDy + yr5TremY, _handAnchor.z + procDz);
        handRoot.rotation.set(HAND_BASE_ROT.x + procRx, HAND_BASE_ROT.y + procRy, HAND_BASE_ROT.z + procRz);
        if (handVisibleTimer > 0) {
          handVisibleTimer -= dt;
          if (handFollowIdle && !handIdleSwitched && handActiveAction !== 'lina_hand_tremble_idle' && handVisibleTimer < 2.6) {
            const idleAct = handActions.lina_hand_tremble_idle;
            if (idleAct) {
              handIdleSwitched = true;
              handActiveAction = 'lina_hand_tremble_idle';
              activeProceduralGesture = null;
              const prevAct = handCurrentClipAction;
              idleAct.reset().setLoop(THREE.LoopRepeat, Infinity);
              idleAct.setEffectiveTimeScale(1);
              idleAct.setEffectiveWeight(1);
              idleAct.play();
              if (prevAct && prevAct !== idleAct) {
                prevAct.crossFadeTo(idleAct, 0.48, false);
              } else {
                idleAct.fadeIn(0.45);
              }
              handCurrentClipAction = idleAct;
            }
          }
          if (handVisibleTimer <= 0) {
            handPhase = 'exiting';
            handPhaseT = 0;
          }
        }
      } else if (handPhase === 'exiting') {
        handPhaseT = Math.min(1, handPhaseT + dt / HAND_EXIT_DUR);
        const easeIn = handPhaseT * handPhaseT * handPhaseT;
        const keep = 1 - easeIn;
        handRoot.position.set(
          _handAnchor.x + HAND_OFFSCREEN_DELTA.x * easeIn + procDx * keep,
          _handAnchor.y + HAND_OFFSCREEN_DELTA.y * easeIn + procDy * keep,
          _handAnchor.z + HAND_OFFSCREEN_DELTA.z * easeIn + procDz * keep,
        );
        handRoot.rotation.set(
          HAND_BASE_ROT.x + procRx * keep,
          HAND_BASE_ROT.y + procRy * keep,
          HAND_BASE_ROT.z + procRz * keep,
        );
        if (handPhaseT >= 1) {
          handRoot.visible = false;
          handPhase = 'hidden';
          handPhaseT = 0;
          activeProceduralGesture = null;
          if (pendingHandLod && pendingHandLod !== handLoadedLod) {
            const nextLod = pendingHandLod;
            pendingHandLod = null;
            ensureHandMounted(nextLod);
          }
        }
      }
      }
    }

    // 埃利亚斯第一人称年轻手微动收回
    if (eliasFpHand?.visible) {
      eliasHandTimer -= dt;
      eliasFpHand.position.y = -0.24 + Math.sin(Math.min(1, Math.max(0, eliasHandTimer)) * Math.PI) * 0.04;
      if (eliasHandTimer <= 0) eliasFpHand.visible = false;
    }

    // 纸屑粒子飘落更新
    if (confettiPoints.visible) {
      let anyAlive = false;
      const arr = confettiGeo.attributes.position.array;
      for (let i = 0; i < confettiMax; i++) {
        if (confettiLife[i] <= 0) continue;
        anyAlive = true;
        confettiLife[i] -= dt;
        confettiVel[i * 3 + 1] -= 1.15 * dt;
        arr[i * 3] += (confettiVel[i * 3] + Math.sin(elapsed * 3.1 + i) * 0.35) * dt;
        arr[i * 3 + 1] += confettiVel[i * 3 + 1] * dt;
        arr[i * 3 + 2] += (confettiVel[i * 3 + 2] + Math.cos(elapsed * 2.7 + i) * 0.35) * dt;
      }
      confettiGeo.attributes.position.needsUpdate = true;
      if (!anyAlive) confettiPoints.visible = false;
    }
  }

  function getHandDebugState() {
    let inSceneTree = false;
    let cur = handRoot;
    while (cur) {
      if (cur === scene) { inSceneTree = true; break; }
      cur = cur.parent;
    }
    let ndcBounds = null;
    if (handRoot && handMesh && camera) {
      camera.updateMatrixWorld(true);
      handRoot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(handRoot);
      if (!box.isEmpty()) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        const pts = [
          new THREE.Vector3(box.min.x, box.min.y, box.min.z),
          new THREE.Vector3(box.min.x, box.min.y, box.max.z),
          new THREE.Vector3(box.min.x, box.max.y, box.min.z),
          new THREE.Vector3(box.min.x, box.max.y, box.max.z),
          new THREE.Vector3(box.max.x, box.min.y, box.min.z),
          new THREE.Vector3(box.max.x, box.min.y, box.max.z),
          new THREE.Vector3(box.max.x, box.max.y, box.min.z),
          new THREE.Vector3(box.max.x, box.max.y, box.max.z),
        ];
        for (const p of pts) {
          p.project(camera);
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
          minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
        }
        ndcBounds = {
          minX: +minX.toFixed(3), maxX: +maxX.toFixed(3),
          minY: +minY.toFixed(3), maxY: +maxY.toFixed(3),
          minZ: +minZ.toFixed(3), maxZ: +maxZ.toFixed(3),
          inViewport: maxX > -1 && minX < 1 && maxY > -1 && minY < 1 && maxZ > -1 && minZ < 1,
        };
      }
    }
    const handTris = handMesh?.geometry
      ? (handMesh.geometry.index ? Math.round(handMesh.geometry.index.count / 3) : Math.round((handMesh.geometry.attributes?.position?.count || 0) / 3))
      : 0;
    return {
      loaded: handLoaded,
      lodTier: handLoadedLod,
      targetLodTier: handTargetLod,
      handTris,
      visible: !!handRoot?.visible,
      phase: handPhase,
      activeAction: handActiveAction,
      activeProceduralGesture,
      proceduralAvailable: PROCEDURAL_GESTURES.slice(),
      availableActions: Object.keys(handActions),
      inSceneTree,
      cameraInScene: camera?.parent === scene,
      dualAgingReady: handDualAgingReady,
      uAge: handAgeUniforms ? +handAgeUniforms.uAge.value.toFixed(2) : null,
      rings: { gold: !!ringGoldMesh?.visible, silver: !!ringSilverMesh?.visible },
      ndcBounds,
    };
  }

  function getBridgeLanternDebugState() {
    const entry = bridgeLanternMountCache.get(bridgeLanternLoadedLod) || null;
    const hookPos = bridgeHookSlot ? bridgeHookSlot.getWorldPosition(new THREE.Vector3()) : null;
    const ropePos = bridgeRopeSlot ? bridgeRopeSlot.getWorldPosition(new THREE.Vector3()) : null;
    const hangingPos = bridgeHangingPivot ? bridgeHangingPivot.getWorldPosition(new THREE.Vector3()) : null;
    return {
      loaded: bridgeLanternLoaded,
      lodTier: bridgeLanternLoadedLod,
      targetLodTier: bridgeLanternTargetLod,
      tris: entry?.tris || null,
      anchorVisible: !!bridgeAnchorGroup?.visible,
      hookVisible: !!(bridgeAnchorGroup?.visible && entry?.hookMesh),
      ropeVisible: !!(bridgeAnchorGroup?.visible && entry?.ropeMesh),
      hangingVisible: !!(bridgeAnchorGroup?.visible && bridgeHangingPivot?.visible),
      heldVisible: !!fpLanternRoot?.visible,
      lanternLightVisible: !!lanternLight.visible,
      hookWorldPos: hookPos ? [+hookPos.x.toFixed(3), +hookPos.y.toFixed(3), +hookPos.z.toFixed(3)] : null,
      ropeWorldPos: ropePos ? [+ropePos.x.toFixed(3), +ropePos.y.toFixed(3), +ropePos.z.toFixed(3)] : null,
      hangingCradleWorldPos: hangingPos ? [+hangingPos.x.toFixed(3), +hangingPos.y.toFixed(3), +hangingPos.z.toFixed(3)] : null,
    };
  }

  function getStarBeaconDebugState() {
    return starBeacons.map((b) => ({
      id: b.def.id,
      label: b.def.label,
      indoorOnly: b.def.indoorOnly,
      visible: !!b.sprite.visible,
      opacity: +b.lastOpacity.toFixed(3),
      dist: Number.isFinite(b.lastDist) ? +b.lastDist.toFixed(2) : null,
      pos: [+b.sprite.position.x.toFixed(2), +b.sprite.position.y.toFixed(2), +b.sprite.position.z.toFixed(2)],
    }));
  }

  function getR17DebugState() {
    return {
      seq: {
        active: r17Seq.active,
        kind: r17Seq.kind,
        elapsed: +r17Seq.elapsed.toFixed(3),
        duration: +r17Seq.duration.toFixed(3),
        speedScale: r17Seq.speedScale,
        year: r17Seq.year,
        lastActionSummary: r17Seq.lastActionSummary,
      },
      yearSpeedScales: YEAR_SPEED_SCALES,
      hand: getHandDebugState(),
      skyPageCurl: skyPageCurl.getDebugState(),
      cloudDent: cloudDentVeil.getDebugState(),
      treeTilt: islandTree?.getTreeTiltState?.() || null,
    };
  }

  const worldApi = {
    root,
    loadBundle,
    ensureCoreMounted,
    ensureHandMounted,
    ensureBridgeLanternMounted,
    setQualityTier,
    applyYearAging,
    playLinaHandCue,
    // Round 17 五大电影演出统一 API
    playR17TurnYear,
    playR17StraightenTree,
    playR17RefuseCloseSky,
    playR17ReconcilePeek,
    playR17Finale,
    playR17TapPaper,
    finishR17Sequence,
    isR17Active: () => !!r17Seq.active,
    getSkyShadowDarkness: () => skyPageCurl.getShadowSweep().darkness,
    flashEliasHand,
    spawnPaperConfetti,
    revealRidgeCrease,
    triggerBridgeEdgeFeedback,
    triggerPageTurnStorm,
    triggerTruthVisuals,
    openOuterRoomEpilogue,
    update,
    getLoadedBundles: () => Array.from(bundleCache.keys()),
    getHandDebugState,
    getBridgeLanternDebugState,
    getStarBeaconDebugState,
    getR17DebugState,
  };

  if (typeof window !== 'undefined') {
    window.__r17Debug = {
      getState: getR17DebugState,
      setLod: (lod) => {
        const nextLod = lod === 'lod1' ? 'lod1' : 'lod0';
        handTargetLod = nextLod;
        return ensureHandMounted(nextLod);
      },
      setYear: (y) => applyHandAgingTier(y),
      triggerAction1: (fromYear = 1, toYear = 2) => playR17TurnYear({ fromYear, toYear }),
      triggerAction2: (year = 1, knockFirst = true) => playR17StraightenTree({ year, knockFirst }),
      triggerAction3Refuse: (angrySec = 30) => playR17RefuseCloseSky({ angrySec }),
      triggerAction3Reconcile: () => playR17ReconcilePeek(),
      triggerAction4Hover: () => playR17Finale({ phase: 'hover' }),
      triggerAction4Close: () => playR17Finale({ phase: 'close_book' }),
      triggerAction4Turn: () => playR17Finale({ phase: 'turn_page' }),
      triggerAction5Tap: () => playR17TapPaper(),
      setPageCurlPreview: async ({
        visible = true,
        curlProgress = 0,
        opacity = 1.0,
        yearFrom = 1,
        yearTo = 2,
        pinchWeight = 0,
        showHand = true,
      } = {}) => {
        finishR17Sequence();
        skyPageCurl.syncFrustumSize?.(camera);
        skyPageCurl.setState({
          visible,
          opacity,
          yearFrom,
          yearTo,
          curlProgress,
          curlRadius: 0.21,
          curlAmplitude: 1.0,
          pinchWeight,
          riftOpen: visible ? (0.18 + 0.35 * Math.sin(Math.min(1, curlProgress) * Math.PI)) : 0,
          riftWarmth: visible ? 0.55 : 0,
          reanchor: true,
        });
        if (showHand && visible) {
          const ok = await ensureHandMounted();
          if (ok && handRoot) {
            applyHandAgingTier(yearFrom);
            handRoot.visible = true;
            handPhase = 'holding';
            handPhaseT = 1;
            handVisibleTimer = 999;
            const anchor = computeHandAnchor(_handAnchor);
            const sweep = Math.sin(Math.min(1, curlProgress) * Math.PI);
            const handSpanX = Math.max(0.68, anchor.x * 0.56);
            handRoot.position.set(
              anchor.x - curlProgress * handSpanX,
              anchor.y + sweep * 0.12 - curlProgress * 0.14,
              anchor.z - sweep * 0.08,
            );
            handRoot.rotation.set(
              HAND_BASE_ROT.x,
              HAND_BASE_ROT.y + curlProgress * 0.28,
              HAND_BASE_ROT.z - sweep * 0.18,
            );
          }
        } else if (handRoot) {
          handRoot.visible = false;
        }
        return skyPageCurl.getDebugState();
      },
      stop: () => finishR17Sequence(),
    };
  }

  return worldApi;
}
