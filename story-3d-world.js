import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';
import { STORY_YEARS } from './story-immersion-data.js?v=20261216c';

/**
 * 《书里的人》3D 延迟加载运行时模块（零首屏加载开销）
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
  islandSnowman = null,
  lowSpec = false,
  storyEngine = null,
} = {}) {
  const root = new THREE.Group();
  root.name = 'Story3DWorldRoot';
  scene.add(root);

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
        if (inlineMap && (inlineMap[name] || (name === 'story_hand_lod0' && inlineMap.story_hand))) {
          gltf = await loader.loadAsync(inlineMap[name] || inlineMap.story_hand);
        } else {
          gltf = await loader.loadAsync(`${BUNDLE_BASE}/${name}.glb?v=20261216c`);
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
  let handFollowIdle = false;
  let handIdleSwitched = false;
  const HAND_ENTER_DUR = 0.55;
  const HAND_EXIT_DUR = 0.65;
  const HAND_OFFSCREEN_DELTA = new THREE.Vector3(0.58, 0.26, 0.20);
  const _handAnchor = new THREE.Vector3();

  function computeHandAnchor(out) {
    const aspect = Math.max(
      1.0,
      Math.min(2.2, camera?.aspect || ((typeof window !== 'undefined' ? window.innerWidth : 1280) / Math.max(1, typeof window !== 'undefined' ? window.innerHeight : 720))),
    );
    // 右上角视口边缘入画锚点：只露五指、清晰 3/4 手背半掌与极窄一小截精致针织袖口，袖管后端稳稳藏出视口右缘（maxX > 1.10，0 浮空截断面）
    const baseX = THREE.MathUtils.clamp(0.82 + (aspect - 1.33) * 0.54, 0.72, 1.30);
    const baseY = 0.27;
    const baseZ = -1.26;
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
      // 校准朝向（ZXY）：ry=+72° 左探、rx=+48° 手背 3/4 朝向镜头（dorsal_z ≈ +0.74，皱纹/老年斑/双戒/五指指甲零遮挡正面呈现）、rz=+36° 右上斜下优雅轻抚山谷
      handRoot.rotation.order = 'ZXY';
      handRoot.rotation.set(0.84, 1.26, 0.63);
      handRoot.scale.setScalar(0.54);
      camera.add(handRoot);
    }

    // 切换挂载的 rig（复用缓存，零重复解析、零丢模型）
    while (handRoot.children.length > 0) {
      handRoot.remove(handRoot.children[0]);
    }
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

  function setQualityTier(tier = 'high') {
    const nextLod = tier === 'performance' ? 'lod1' : 'lod0';
    if (nextLod === handTargetLod) return;
    handTargetLod = nextLod;
    // 仅在手部已延迟加载后才无缝热切换 LOD，绝不触发首屏预载
    if (handLoaded && handLoadedLod !== nextLod) {
      ensureHandMounted(nextLod);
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
      cuffMesh.material.color.setHex(cfg.handCuffHex);
      if (cuffMesh.material.emissive) {
        cuffMesh.material.emissive.setHex(cfg.handCuffHex);
        cuffMesh.material.emissiveIntensity = 0.22;
      }
    }
  }

  async function playLinaHandCue(actionName = 'lina_hand_enter_hover', durationSec = 5.5, { followWithIdle = false } = {}) {
    const tok = ++handCueToken;
    const ok = await ensureHandMounted();
    if (!ok || !handRoot || tok !== handCueToken) return false;
    applyHandAgingTier(storyEngine?.getState?.()?.year || 1);
    handRoot.visible = true;
    if (handPhase === 'hidden' || handPhase === 'exiting') {
      handPhase = 'entering';
      handPhaseT = 0;
    }
    handVisibleTimer = Math.max(1.2, durationSec);
    handActiveAction = actionName;
    handFollowIdle = !!followWithIdle;
    handIdleSwitched = false;
    const act = handActions[actionName] || Object.values(handActions)[0];
    if (act && handMixer) {
      handMixer.stopAllAction();
      act.reset();
      const isLoop = actionName === 'lina_hand_tremble_idle';
      act.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
      act.clampWhenFinished = !isLoop;
      act.fadeIn(0.28).play();
    }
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

  // ── 6. 独立轻量书外房间 3D 尾声视口（延迟加载 story_room.glb）─────────────────
  let outerRoomStop = null;

  async function openOuterRoomEpilogue({ choice = 'close_book', subtitle = '', onDone = null } = {}) {
    if (outerRoomStop) outerRoomStop();
    const gltf = await loadBundle('story_room');

    const overlay = document.createElement('div');
    overlay.id = 'fsv-outer-room-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:178;background:#070a12;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transition:opacity 0.55s ease;';
    overlay.innerHTML = `
      <canvas id="fsv-outer-room-canvas" style="width:100%;height:100%;display:block;"></canvas>
      <div style="position:fixed;top:18px;left:50%;transform:translateX(-50%);text-align:center;color:#f3e5cc;pointer-events:none;text-shadow:0 2px 12px rgba(0,0,0,0.75);">
        <div style="font-size:11px;letter-spacing:0.26em;color:#e5c282;">书外 · 八十四岁的圣诞夜</div>
        <div style="font-size:18px;margin-top:4px;letter-spacing:0.08em;">${subtitle || (choice === 'close_book' ? '台灯熄灭，窗外真雪落了下来' : '台灯还亮着，她又翻开一页')}</div>
      </div>
      <div style="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center;">
        <button type="button" id="fsv-catch-snow-btn" style="padding:9px 18px;border-radius:999px;border:1px solid rgba(235,204,146,0.58);background:rgba(16,22,36,0.82);color:#fff4df;font-size:13px;cursor:pointer;backdrop-filter:blur(8px);">❄️ 伸手接一片雪</button>
        <button type="button" id="fsv-outer-room-close" style="padding:9px 18px;border-radius:999px;border:1px solid rgba(235,204,146,0.42);background:rgba(235,196,128,0.2);color:#fff6e6;font-size:13px;cursor:pointer;backdrop-filter:blur(8px);">回到初雪山谷</button>
      </div>
      <div id="fsv-outer-snow-msg" style="position:fixed;bottom:76px;left:50%;transform:translateX(-50%);max-width:min(520px,90vw);padding:10px 18px;border-radius:12px;background:rgba(10,14,24,0.82);border:1px solid rgba(232,198,140,0.35);color:#f4ead8;font-size:13.5px;line-height:1.65;text-align:center;opacity:0;transition:opacity 0.3s;pointer-events:none;"></div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });

    const canvas = overlay.querySelector('#fsv-outer-room-canvas');
    const msgEl = overlay.querySelector('#fsv-outer-snow-msg');
    let subRenderer = null;
    let rafId = 0;

    if (gltf && canvas) {
      subRenderer = new THREE.WebGLRenderer({ canvas, antialias: !lowSpec, powerPreference: 'high-performance' });
      subRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowSpec ? 1.25 : 1.75));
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
      msgEl.style.opacity = '1';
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
    if (!st || !st.enabled) {
      paperGrainDecal.visible = false;
      lanternLight.visible = false;
      return;
    }

    // 提灯纸纹贴花跟随玩家（仅提灯开启且室外时显示）
    const showLantern = !!st.lanternHeld && !indoor && !!playerPos;
    paperGrainDecal.visible = showLantern;
    lanternLight.visible = showLantern;
    if (showLantern) {
      paperGrainDecal.position.set(playerPos.x, Math.max(0.06, playerPos.y - 1.56), playerPos.z);
      paperGrainMat.opacity = 0.58 + Math.sin(elapsed * 2.4) * 0.08;
      lanternLight.position.set(playerPos.x, playerPos.y + 0.12, playerPos.z);
      lanternLight.intensity = 2.6 + Math.sin(elapsed * 4.2) * 0.25;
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

    // 莉娜之手平滑入画 -> 停留/微颤交叉淡入 -> 平滑收回画外（彻底消除 visible=false 突兀凭空消失）
    if (handMixer && handRoot?.visible) {
      handMixer.update(dt);
      computeHandAnchor(_handAnchor);
      if (handPhase === 'entering') {
        handPhaseT = Math.min(1, handPhaseT + dt / HAND_ENTER_DUR);
        const easeOut = 1 - Math.pow(1 - handPhaseT, 3);
        const offMul = 1 - easeOut;
        handRoot.position.set(
          _handAnchor.x + HAND_OFFSCREEN_DELTA.x * offMul,
          _handAnchor.y + HAND_OFFSCREEN_DELTA.y * offMul,
          _handAnchor.z + HAND_OFFSCREEN_DELTA.z * offMul,
        );
        if (handPhaseT >= 1) {
          handPhase = 'holding';
          handPhaseT = 0;
        }
      } else if (handPhase === 'holding') {
        const swayY = Math.sin(elapsed * 1.45) * 0.012;
        const swayX = Math.cos(elapsed * 1.1) * 0.008;
        handRoot.position.set(_handAnchor.x + swayX, _handAnchor.y + swayY, _handAnchor.z);
        if (handVisibleTimer > 0) {
          handVisibleTimer -= dt;
          if (handFollowIdle && !handIdleSwitched && handActiveAction !== 'lina_hand_tremble_idle' && handVisibleTimer < 2.6) {
            const idleAct = handActions.lina_hand_tremble_idle;
            if (idleAct) {
              handIdleSwitched = true;
              handActiveAction = 'lina_hand_tremble_idle';
              idleAct.reset().setLoop(THREE.LoopRepeat, Infinity);
              idleAct.fadeIn(0.45).play();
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
        handRoot.position.set(
          _handAnchor.x + HAND_OFFSCREEN_DELTA.x * easeIn,
          _handAnchor.y + HAND_OFFSCREEN_DELTA.y * easeIn,
          _handAnchor.z + HAND_OFFSCREEN_DELTA.z * easeIn,
        );
        if (handPhaseT >= 1) {
          handRoot.visible = false;
          handPhase = 'hidden';
          handPhaseT = 0;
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
      availableActions: Object.keys(handActions),
      inSceneTree,
      cameraInScene: camera?.parent === scene,
      dualAgingReady: handDualAgingReady,
      uAge: handAgeUniforms ? +handAgeUniforms.uAge.value.toFixed(2) : null,
      rings: { gold: !!ringGoldMesh?.visible, silver: !!ringSilverMesh?.visible },
      ndcBounds,
    };
  }

  return {
    root,
    loadBundle,
    ensureCoreMounted,
    ensureHandMounted,
    setQualityTier,
    applyYearAging,
    playLinaHandCue,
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
  };
}
