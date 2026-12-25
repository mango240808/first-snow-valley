// 北欧电影感写实木屋室内（1:1 真实物理净空，严丝合缝对齐 cabin.glb 门窗与坡顶）
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { mergeGeometries } from "../vendor/BufferGeometryUtils.js";
import { createProceduralTextures } from "./scene/textures.js?v=20261224r48";
import { createInteriorEnvMap, createMaterials } from "./scene/materials.js?v=20261224r48";
import { createRoom, ROOM_SPEC } from "./scene/room.js?v=20261225r56b1";
import { createBouquetStudio } from "../bouquet-studio.js?v=20261225r56b1";
import { createVinylShelf } from "../vinyl-shelf.js?v=20261224r47";
import { createCrumpledPaperNote } from "../crumpled-paper-note.js?v=20261222r33";
import { getVaseInnerRadius } from "../bouquet-flowers.js?v=20261225r56b1";
import { createFireplace } from "./scene/fireplace.js?v=20261225r56b1";
import { createTree } from "./scene/tree.js?v=20261225r56b1";
import { createTable } from "./scene/table.js?v=20261225r56b1";
import { createOutside } from "./outside.js?v=20261225r56b1";
import { createLighting } from "./lighting.js?v=20261225r55";
import { AudioEngine } from "./audio.js?v=20261224r47";
import { assignCabinLightmapUVs, buildCabinBakeProxyGLB } from "./scene/lightmap-uv.js";
import { createCabinLightmapRuntime } from "./scene/lightmap-runtime.js?v=20261225r56b1";

const KEYMAP = {
  Digit1: "starlight",
  Digit2: "warmglow",
  Digit3: "santa-hat",
  Digit4: "fire-sound",
  Digit5: "musicbox",
  Digit6: "gift",
};

const INTERACTION_PROMPTS = {
  "add-firewood": "左键 / E · 往壁炉添柴拨火",
  "window-frost": "按住左键 / 拖动 · 擦拭窗上的冰霜",
  "toggle-curtains": "左键 / E · 拉合深红丝绒窗帘",
  "gramophone": "左键 / E · 打开黑胶唱片架抽取选碟",
  "vinyl-record-0": "左键 / E · 播放红盘 · 松下優也《冬空》",
  "vinyl-record-1": "左键 / E · 播放绿盘 · 松下優也《Bird》",
  "vinyl-record-2": "左键 / E · 播放蓝盘 · supercell《星が瞬くこんな夜に》",
  "vinyl-record-3": "左键 / E · 播放暖金盘 · 小林未郁《EGO》",
  "carousel": "左键 / E · 启停迷你旋转木马音乐盒",
  "jack-in-box": "左键 / E · 摇动发条惊喜弹跳盒",
  "pet-cat": "左键 / E · 轻抚壁炉前酣睡的小橘猫",
  "play-yarn": "左键 / E · 滚动毛线球逗小橘猫玩耍 🧶",
  "feed-cat": "左键 / E · 给小橘猫喂一块香脆小鱼干 🐟",
  "pour-kettle": "左键 / E · 用沸腾的铸铁水壶给热可可续杯 ☕",
  "roast-chestnuts": "左键 / E · 翻烤壁炉边滋滋作响的糖炒板栗 🌰",
  "stocking-surprise": "左键 / E · 摇动圣诞袜喷出惊喜糖果星火",
  "musicbox-object": "左键 / E · 启停旋转木马音乐盒",
  "telescope": "左键 / E · 透过黄铜望远镜眺望极光",
  "snowglobe": "左键 / E · 捧起冬日极光水晶球（擦霜 / 360° 观赏）",
  "toggle-chandelier": "左键 / E · 开关顶部锻铁吊灯",
  "toggle-lamp": "左键 / E · 开关台灯与复古褶皱落地灯",
  "toggle-tree-lights": "左键 / E · 切换圣诞树闪烁灯光模式",
  "tree-star": "左键 / E · 点亮树顶星光",
  "drink-cocoa": "左键 / E · 品尝一杯热可可",
  "cookies": "左键 / E · 品尝姜饼曲奇与温牛奶",
  "open-diary": "左键 / E · 翻阅《初雪山谷的守灯人手记》（纸艺漫游世界）",
  "open-ledger-book": "左键 / E · 翻看灰布旧账本《边角账》（手工立体书）",
  "clock-chime": "左键 / E · 聆听机械摆钟报时",
  "table-gift": "左键 / E · 打开圣诞惊喜礼盒",
  "candle": "左键 / E · 轻拨烛火",
  "nutcracker": "左键 / E · 让胡桃夹子士兵行军礼踏步",
  "shredded-photo-tree": "左键 / E · 观赏「碎纸照片树手办」",
  "open-bouquet-studio": "左键 / E · 采几枝冬日花，扎一束不会谢的花束",
};

const DIARY_PAGES = [
  {
    date: "十一月廿八日 · 初雪",
    title: "第一场雪落在松林之前",
    body: "傍晚风向转北，山谷里的河面结出第一层薄冰。我把屋檐下的桦木劈柴重新码整齐，检查了烟囱铁罩和六格窗栓。天黑前飘起了细碎的干雪，壁炉点起第一把火，橡木梁发出很轻的一声木响，像是小屋也醒了。",
  },
  {
    date: "十二月九日 · 极光夜",
    title: "绿色的光幕越过北面山脊",
    body: "零点过后气压骤降，天穹彻底放晴。我擦开观景窗上的薄霜，架好黄铜望远镜——四层极光正像被风拂动的丝绸，沿着山谷纵深垂落。底边是明亮的翠绿，顶端融进淡紫色的星海，雪坡上都映着一层极淡的青光。",
  },
  {
    date: "十二月十八日 · 暴雪封山",
    title: "守炉、黑胶与热可可",
    body: "风雪连着刮了整夜，门廊积雪没过脚踝。关上吊灯，只留壁炉的旺火与桌角那盏绿罩台灯，唱针落在老黑胶上发出细微的沙沙声。铜壶里煮着加了肉桂的热可可，听着屋顶松木抵住北风的闷响，这里比世界任何角落都安稳。",
  },
  {
    date: "十二月廿四日 · 平安夜",
    title: "致误入初雪山谷的旅人",
    body: "如果你推开这扇木门，说明你沿着雪地脚印找到了这盏亮着的门廊提灯。炉边筐里备足了干柴，窗边的望远镜已对准北岭，留声机旁放着三张我最爱的唱片。请不必拘束——添一把火，喝杯热可可，在这里安心歇到天明。",
  },
];

const COCOA_QUOTES = [
  "热可可带着肉桂与烘烤棉花糖的暖香，窗外的风雪仿佛远了一些。",
  "温热的瓷杯贴在掌心，壁炉的火光在眼角轻轻摇曳。",
  "啜下一口浓郁的可可，连指尖都被这间冬夜小屋烘暖了。",
];

const FIRE_LEVEL_NAMES = { 1: "微火余烬", 2: "温暖常燃", 3: "熊熊旺火" };

export function createChristmasInterior({ THREE: T, parent, floorY, camera, renderer, pbrSuite = null, indoorEnvMap = null, heroAssets = null, lowSpec = false }) {
  const scale = 1.0; // 1:1 真实物理净空（5.84m × 4.40m，檐高 2.48m，屋脊 3.46m）
  const isMobileIndoor = !!(
    typeof window !== "undefined" && window.FirstSnowDevice
      ? window.FirstSnowDevice.isMobile
      : (typeof document !== "undefined" && document.body?.classList?.contains("is-mobile-touch"))
  );
  const appendModeToUrl = (url) => {
    if (!url || typeof url !== "string") return url;
    const modeTag = isMobileIndoor ? "mobile" : "desktop";
    if (/[?&]mode=/.test(url)) return url;
    return `${url}${url.includes("?") ? "&" : "?"}mode=${modeTag}`;
  };

  const curQualityTier = (typeof window !== "undefined" && window.__merged?.getQualityTelemetry?.()?.tier) || (isMobileIndoor ? "performance" : "high");
  const lowSpecTex = isMobileIndoor && curQualityTier === "performance";
  const textures = createProceduralTextures({ lowSpec: lowSpecTex });
  const envMap = indoorEnvMap || createInteriorEnvMap(renderer);
  const materials = createMaterials(textures, envMap, pbrSuite);

  const audio = new AudioEngine();
  const room = createRoom(materials, textures, heroAssets);
  const outside = createOutside(materials, textures, heroAssets);
  const fireplace = createFireplace(materials, textures, heroAssets);
  const tree = createTree(materials, textures, heroAssets);
  let onShredTreeStateProxy = () => {};
  const table = createTable(materials, textures, {
    audio,
    heroAssets,
    onShredTreeStateChange: (st) => onShredTreeStateProxy(st),
    onToast: (m) => showToast(m),
  });
  const shreddedTree = table.shreddedTree;

  const root = new T.Group();
  root.name = "christmas-interior";
  root.position.set(0, floorY, 0);
  root.scale.setScalar(scale);
  root.visible = false;
  root.add(room.group, outside.group, fireplace.group, tree.group, table.group);
  parent.add(root);

  const lighting = createLighting(
    { add: (...objs) => root.add(...objs) },
    {
      fire: fireplace.fireAnchor,
      tree: tree.anchor,
      chandelier: room.anchors.chandelier,
      floorLamp: table.anchors.floorLamp,
      lantern: table.anchors.lantern,
      window: outside.windowAnchor,
    },
    textures,
    { lowSpec: isMobileIndoor },
  );

  // ── Phase 2: 在静态合批前为木屋建筑与主要静态家具分配确定性非重叠 uv1 光照贴图图集 ──
  const lightmapUvStats = assignCabinLightmapUVs(root, { atlasRes: 1024, borderPx: 8 });

  // ── 室内实时阴影白名单清洗（轨道 B-1）：关闭细小摆件/挂饰/吊灯细环的重复阴影投射，保留全部大件家具/架构/圣诞树主体阴影与 Cycles Lightmap 接触阴影 ──
  const INDOOR_NO_SHADOW_GROUPS = new Set([
    "open-book",
    "mini-carousel",
    "cookies-and-milk",
    "jack-in-the-box",
    "cocoa-mug",
    "table-gift",
    "desk-lamp",
    "copper-kettle",
    "brass-glasses",
    "mantle-candles",
    "mantle-snowglobe",
    "hearth-chestnut-skillet",
    "firewood-basket",
    "hearth-cast-kettle",
    "fireplace-bellows",
    "mantle-clock",
    "knit-stocking",
    "cat-fish-dish",
    "tree-gift",
    "tree-topper",
    "iron-chandelier",
    "wall-sconce",
    "window-center-wreath",
    "vinyl-record-crate",
    "windowsill-bouquet-set",
  ]);
  function pruneIndoorSmallShadows(rootObj) {
    let disabledCount = 0;
    const underNoShadowGroup = (obj) => {
      let cur = obj;
      while (cur && cur !== rootObj) {
        if (cur.name && INDOOR_NO_SHADOW_GROUPS.has(cur.name)) return true;
        cur = cur.parent;
      }
      return false;
    };
    rootObj.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      if (underNoShadowGroup(o)) {
        o.castShadow = false;
        disabledCount++;
      }
    });
    return disabledCount;
  }
  const prunedIndoorShadows = pruneIndoorSmallShadows(root);

  // ── 静态同材质建筑构件与小物件合批降 Draw Call（绝不合并交互对象与动态件，严格保留 uv1）──
  function mergeMeshBuckets(buckets, invParentMat, targetParent, keepCastReceive = true) {
    let mergedGroups = 0;
    let removedMeshes = 0;
    const relMat = new T.Matrix4();
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const geos = [];
      const validMeshes = [];
      const bucketHasLm = !!(list[0].userData?.hasLightmapUV && list[0].geometry?.attributes?.uv1);
      for (const mesh of list) {
        const src = mesh.geometry;
        if (!src.attributes || !src.attributes.position) continue;
        const g = src.index ? src.toNonIndexed() : src.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute("uv", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        if (bucketHasLm && !g.attributes.uv1) {
          g.setAttribute("uv1", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const attrName of Object.keys(g.attributes)) {
          if (attrName !== "position" && attrName !== "normal" && attrName !== "uv" && !(bucketHasLm && attrName === "uv1")) {
            g.deleteAttribute(attrName);
          }
        }
        relMat.multiplyMatrices(invParentMat, mesh.matrixWorld);
        g.applyMatrix4(relMat);
        geos.push(g);
        validMeshes.push(mesh);
      }
      if (geos.length < 2) {
        geos.forEach((g) => g.dispose());
        continue;
      }
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const sample = validMeshes[0];
      const combined = new T.Mesh(merged, sample.material);
      if (keepCastReceive) {
        combined.castShadow = sample.castShadow;
        combined.receiveShadow = sample.receiveShadow;
      }
      if (bucketHasLm) combined.userData.hasLightmapUV = true;
      targetParent.add(combined);
      for (const old of validMeshes) {
        if (old.parent) old.parent.remove(old);
        removedMeshes++;
      }
      mergedGroups++;
    }
    return { mergedGroups, removedMeshes };
  }

  function batchStaticMeshes(rootObj) {
    rootObj.updateMatrixWorld(true);
    const invRoot = rootObj.matrixWorld.clone().invert();
    const isProtected = (obj) => {
      let cur = obj;
      while (cur && cur !== rootObj) {
        if (!cur.visible) return true;
        const ud = cur.userData;
        if (ud && (ud.interaction || ud.dynamic || ud.noBatch || ud.curtainBase)) return true;
        cur = cur.parent;
      }
      return false;
    };
    const buckets = new Map();
    let beforeMeshes = 0;
    rootObj.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || Array.isArray(o.material)) return;
      beforeMeshes++;
      if (!o.visible || isProtected(o)) return;
      const m = o.material;
      if (m.transparent || m.isShaderMaterial) return;
      const hasLm = o.userData?.hasLightmapUV && o.geometry.attributes?.uv1 ? 1 : 0;
      const key = `${m.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${hasLm}`;
      let list = buckets.get(key);
      if (!list) { list = []; buckets.set(key, list); }
      list.push(o);
    });

    const batchGroup = new T.Group();
    batchGroup.name = "static-batched";
    const { mergedGroups, removedMeshes } = mergeMeshBuckets(buckets, invRoot, batchGroup, true);
    if (mergedGroups > 0) rootObj.add(batchGroup);

    // 轨道 B-2：对白名单静态骨架交互组（翻开书/柴火篮）在组内按材质本地合批，严格跳过隐藏回退容器
    const LOCAL_BATCH_INTERACTIVES = new Set(["open-book", "firewood-basket"]);
    let localMergedGroups = 0;
    let localRemovedMeshes = 0;
    const localTargets = [];
    rootObj.traverse((o) => {
      if (o.name && LOCAL_BATCH_INTERACTIVES.has(o.name)) localTargets.push(o);
    });
    for (const grp of localTargets) {
      grp.updateMatrixWorld(true);
      const invGrp = grp.matrixWorld.clone().invert();
      const subBuckets = new Map();
      const isChildProtected = (obj) => {
        let cur = obj;
        while (cur && cur !== grp) {
          if (!cur.visible) return true;
          const ud = cur.userData;
          if (ud && (ud.dynamic || ud.noBatch || ud.curtainBase)) return true;
          cur = cur.parent;
        }
        return false;
      };
      grp.traverse((o) => {
        if (o === grp || !o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || Array.isArray(o.material)) return;
        if (!o.visible || isChildProtected(o)) return;
        const m = o.material;
        if (m.transparent || m.isShaderMaterial) return;
        const hasLm = o.userData?.hasLightmapUV && o.geometry.attributes?.uv1 ? 1 : 0;
        const key = `${m.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${hasLm}`;
        let list = subBuckets.get(key);
        if (!list) { list = []; subBuckets.set(key, list); }
        list.push(o);
      });
      const res = mergeMeshBuckets(subBuckets, invGrp, grp, true);
      localMergedGroups += res.mergedGroups;
      localRemovedMeshes += res.removedMeshes;
    }

    let afterMeshes = 0;
    rootObj.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) afterMeshes++; });
    return {
      beforeMeshes,
      afterMeshes,
      mergedGroups: mergedGroups + localMergedGroups,
      removedMeshes: removedMeshes + localRemovedMeshes,
      prunedIndoorShadows,
    };
  }
  const batchStats = batchStaticMeshes(root);
  // 全室内 InstancedMesh 包围球安全护航（彻底杜绝转视角时壁炉石块/花环/书架/圣诞树枝叶被错误视锥裁剪！）
  root.traverse((o) => {
    if (o.isInstancedMesh) {
      if (!o.boundingBox) o.computeBoundingBox();
      if (!o.boundingSphere) o.computeBoundingSphere();
      o.frustumCulled = false;
    }
  });

  // ── Phase 2: 接入 Cycles 3 通道分离式 Lightmap（火光 GI / 中性窗光 GI / 多弹射 AO）──
  const lightmapRuntime = createCabinLightmapRuntime({
    renderer,
    root,
    uvStats: lightmapUvStats,
    basePath: "./assets/lightmaps",
  });
  lighting.setLightmapRuntime?.(lightmapRuntime);

  // ── Round 55: 异步加载并热挂载 Blender 厚实体 45.2㎡ 室内架构 (cabin_interior_arch.glb)，带完整 uv1 Lightmap + 橡木地板 SSR ──
  const R55_INDOOR_ARCH = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));
  let indoorArchLoaded = false;
  if (R55_INDOOR_ARCH && typeof room.attachInteriorArchGLB === "function") {
    const archUrl = (typeof window !== "undefined" && window.__CABIN_INTERIOR_ARCH_GLB)
      ? window.__CABIN_INTERIOR_ARCH_GLB
      : "./assets/cabin_interior_arch.glb?v=20261225r56b1";
    new GLTFLoader().loadAsync(archUrl).then((gltf) => {
      if (!gltf || !gltf.scene) return;
      const archFloor = room.attachInteriorArchGLB(gltf.scene, envMap);
      fireplace.setUseArchHearth?.(true);
      lightmapRuntime.patchSubtree?.(gltf.scene);
      indoorArchLoaded = true;
      try {
        window.__R55_INDOOR_ARCH_READY = true;
        if (archFloor && window.__merged?.registerIndoorFloorSSR) {
          window.__merged.registerIndoorFloorSSR(archFloor);
        }
      } catch (_) {}
    }).catch((err) => {
      console.warn("[R55] cabin_interior_arch.glb fallback to procedural:", err);
    });
  }

  const raycaster = new T.Raycaster();
  raycaster.params.Points.threshold = 0.05;
  const pointer = new T.Vector2();
  const interactives = [];
  let lastAsyncInteractMask = -1;
  function rebuildInteractives() {
    interactives.length = 0;
    root.traverse((object) => {
      if (object.userData && object.userData.interaction) interactives.push(object);
    });
  }
  function syncAsyncInteractives() {
    if (!heroAssets?.getSlot) return;
    const mask =
      (heroAssets.getSlot("vinyl_record_crate")?.loaded ? 1 : 0) |
      (heroAssets.getSlot("mantel_candles")?.loaded ? 2 : 0) |
      (heroAssets.getSlot("hearth_chestnut_skillet")?.loaded ? 4 : 0) |
      (heroAssets.getSlot("cat_fish_dish")?.loaded ? 8 : 0) |
      (heroAssets.getSlot("cat_yarn_ball")?.loaded ? 16 : 0);
    if (mask !== lastAsyncInteractMask) {
      lastAsyncInteractMask = mask;
      rebuildInteractives();
    }
  }
  rebuildInteractives();

  const state = { fireSound: false, warmGlow: false, snowHat: false, musicBox: false };
  const sharedState = {
    fireLevel: 2, // 1 微火 / 2 常燃 / 3 旺火
    curtainsOpen: true,
    lights: { chandelier: true, lamp: true, tree: true },
    gramophoneTrack: -1, // -1 停止, 0/1/2 三首曲目
    telescopeActive: false,
    shredTreeActive: false,
    diaryOpen: false,
    diaryPage: 0,
    frostWipes: 0,
  };
  let warmGlowLeft = 0;
  let fireDecayTimer = 0;
  let cocoaQuoteIdx = 0;
  let toastTimer = null;
  let warmVigTimer = null;

  // 望远镜实时眺望与无级变焦状态（1.0× ~ 8.0× 对应 FOV 42° ~ 6°，由 main.js 接管相机并必见圣诞老人招手+流星）
  const zoomToFov = (z) => {
    const clamped = Math.max(1.0, Math.min(8.0, z));
    return 6.0 + 36.0 * (1.0 - Math.log(clamped) / Math.log(8.0));
  };
  const telescopeState = {
    active: false,
    yawOffset: 0,
    pitchOffset: 0,
    zoom: 1.8,
    targetFov: zoomToFov(1.8),
    waveNotified: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };

  // DOM 交互元素引用（纯离线本地 DOM）
  const getEl = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const crosshairEl = getEl("crosshair");
  const promptEl = getEl("interact-prompt");
  const warmVigEl = getEl("warm-vignette");
  const scopeOverlayEl = getEl("telescope-overlay");
  const scopeZoomReadoutEl = getEl("telescope-zoom-readout");
  const scopeTipEl = getEl("telescope-tip");
  const diaryModalEl = getEl("diary-modal");
  const papercraftIframeEl = getEl("papercraft-iframe");
  const ledgerModalEl = getEl("ledger-modal");
  const ledgerIframeEl = getEl("ledger-iframe");
  const ledgerCloseBtn = getEl("ledger-modal-close");
  let ledgerBookOpen = false;
  const papercraftHintEl = getEl("papercraft-hint");
  const papercraftCloseBtn = getEl("papercraft-modal-close");
  const snowglobeModalEl = getEl("snowglobe-modal");
  function finishOverlayClose(iframeEl = null) {
    downPos = null;
    isWipingFrost = false;
    if (typeof window !== "undefined") window.__cabinWipingFrost = false;
    clearHoverHighlight();
    try { iframeEl?.contentWindow?.blur?.(); } catch (_) {}
    try { iframeEl?.blur?.(); } catch (_) {}
    if (typeof window !== "undefined") {
      window.__fsvReleaseOverlayInteraction?.({ iframeEl });
    }
  }

  const snowglobeIframeEl = getEl("snowglobe-iframe");
  const snowglobeCloseBtn = getEl("snowglobe-modal-close");
  sharedState.snowglobeOpen = false;
  let sgLastTrigger = null;
  let sgVeilTimer = null;
  function ensureFrameVeil(modalEl) {
    const wrap = modalEl?.querySelector?.(".papercraft-frame-wrap");
    if (!wrap) return null;
    let veil = wrap.querySelector(".papercraft-veil");
    if (!veil) {
      veil = document.createElement("div");
      veil.className = "papercraft-veil";
      veil.setAttribute("aria-hidden", "true");
      wrap.appendChild(veil);
    }
    return wrap;
  }
  function setSnowglobeOpen(open) {
    const next = !!open;
    if (next === sharedState.snowglobeOpen && !next) return;
    const wasOpen = sharedState.snowglobeOpen;
    sharedState.snowglobeOpen = next;
    if (typeof window !== "undefined") window.__snowglobeModalOpen = next;
    window.__fsvAudio?.setExternalOverlay?.("snowglobe", next);
    const sgWrap = ensureFrameVeil(snowglobeModalEl);
    if (sgVeilTimer) { clearTimeout(sgVeilTimer); sgVeilTimer = null; }
    if (next) {
      sgLastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (sgWrap) sgWrap.classList.add("is-loading-veil");
    }
    if (snowglobeModalEl) {
      snowglobeModalEl.classList.toggle("is-visible", next);
      snowglobeModalEl.setAttribute("aria-hidden", next ? "false" : "true");
    }
    if (next) {
      if (sharedState.diaryOpen) setDiaryOpen(false);
      if (sharedState.shredTreeActive) setShredTreeInspect(false);
      if (telescopeState.active) setTelescopeActive(false);
      if (typeof document !== "undefined" && document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      if (snowglobeIframeEl) {
        window.__story?.registerIframe?.(snowglobeIframeEl);
        const curSrc = snowglobeIframeEl.getAttribute("src");
        const curSrcdoc = snowglobeIframeEl.getAttribute("srcdoc");
        const liftVeil = () => {
          if (sgVeilTimer) { clearTimeout(sgVeilTimer); sgVeilTimer = null; }
          sgWrap?.classList.remove("is-loading-veil");
        };
        if (!curSrcdoc && (!curSrc || curSrc === "about:blank")) {
          const baseSrc = snowglobeIframeEl.getAttribute("data-src") || "./snow-globe/index.html?v=20261224r51b1";
          snowglobeIframeEl.addEventListener("load", liftVeil, { once: true });
          sgVeilTimer = setTimeout(liftVeil, 340);
          if (typeof window !== "undefined" && window.__SNOWGLOBE_HTML) {
            snowglobeIframeEl.removeAttribute("src");
            snowglobeIframeEl.setAttribute("srcdoc", window.__SNOWGLOBE_HTML);
          } else {
            snowglobeIframeEl.setAttribute("src", appendModeToUrl(baseSrc));
          }
        } else {
          sgVeilTimer = setTimeout(liftVeil, 110);
          try { snowglobeIframeEl.contentWindow?.postMessage({ type: "snowglobe-visibility", visible: true }, "*"); } catch (_) {}
        }
      }
    } else if (wasOpen) {
      sgWrap?.classList.remove("is-loading-veil");
      if (snowglobeIframeEl) {
        try { snowglobeIframeEl.contentWindow?.postMessage({ type: "snowglobe-visibility", visible: false }, "*"); } catch (_) {}
      }
      finishOverlayClose(snowglobeIframeEl);
      window.__fsvSeamless?.returnFromDive?.();
      if (sgLastTrigger && document.contains(sgLastTrigger)) {
        try { sgLastTrigger.focus({ preventScroll: true }); } catch (_) {}
        sgLastTrigger = null;
      }
    }
  }
  snowglobeCloseBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setSnowglobeOpen(false);
  });
  if (typeof window !== "undefined") {
    window.addEventListener("message", (ev) => {
      if (ev?.data?.type === "snowglobe-close" && sharedState.snowglobeOpen) {
        setSnowglobeOpen(false);
      }
    });
  }

  // ── Module C：雪夜电子插花 · 3D 花束工坊（蓝晒扉页 + 窗台花瓶双向同步）──
  sharedState.bouquetOpen = false;
  const bouquetStudio = createBouquetStudio({
    audio,
    onOpenChange(isOpen) {
      sharedState.bouquetOpen = !!isOpen;
      if (typeof window !== "undefined") window.__bouquetModalOpen = !!isOpen;
      if (isOpen) {
        if (sharedState.diaryOpen) setDiaryOpen(false);
        if (sharedState.snowglobeOpen) setSnowglobeOpen(false);
        if (sharedState.shredTreeActive) setShredTreeInspect(false);
        if (telescopeState.active) setTelescopeActive(false);
        if (typeof document !== "undefined" && document.pointerLockElement) {
          try { document.exitPointerLock?.(); } catch (_) {}
        }
        clearHoverHighlight();
      } else {
        finishOverlayClose(null);
      }
    },
    onPlaceInVase(recipe) {
      invoke(room, "setVaseBouquet", recipe);
    },
    onToast(msg) {
      showToast(msg);
    },
  });
  function setBouquetOpen(open) {
    const next = !!open;
    if (next) bouquetStudio.open();
    else bouquetStudio.close();
  }
  function getBouquetPropAudit() {
    const refs = invoke(room, "getBouquetPropRefs");
    if (!refs || !refs.vaseGroup || !refs.albumGroup) return null;
    root.updateMatrixWorld(true);
    const boxOf = (obj) => {
      const b = new T.Box3().setFromObject(obj);
      return {
        box: b,
        min: [b.min.x, b.min.y, b.min.z],
        max: [b.max.x, b.max.y, b.max.z],
      };
    };
    const gapBetween = (a, b) => {
      const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
      const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
      const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
      const dist = Math.hypot(dx, dy, dz);
      const intersects = a.intersectsBox(b);
      return { intersects, distCm: +(dist * 100).toFixed(2) };
    };
    const hw = ROOM_SPEC.W * 0.5;
    const isR55Arch = hw > 3.4;
    // 在室内局部坐标空间校验（兼容外部偏移/旋转），以新版厚墙东墙内表面 X = hw、窗台顶面 0.9625m 与窗玻璃 X = hw + 0.17 为准
    const localBoxOf = (obj, skipObj = null) => {
      const b = new T.Box3();
      const invRoot = root.matrixWorld.clone().invert();
      obj.traverse((n) => {
        if (!n.isMesh || !n.visible || !n.geometry) return;
        let p = n;
        while (p && p !== root) {
          if (!p.visible || (skipObj && p === skipObj)) return;
          p = p.parent;
        }
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        const nb = n.geometry.boundingBox.clone();
        nb.applyMatrix4(invRoot.clone().multiply(n.matrixWorld));
        b.union(nb);
      });
      return b;
    };
    const vaseBodyBox = localBoxOf(refs.vaseGroup, refs.bouquetSlotGroup);
    const vaseWithBouquetBox = localBoxOf(refs.vaseGroup);
    const albumBox = localBoxOf(refs.albumGroup);
    const mapBox = refs.mapFrame ? localBoxOf(refs.mapFrame) : null;
    // 东墙室内表面与窗下护墙板（新建筑中窗洞跨度 z ∈ [-0.335, 1.035] 内无高于窗台的腰线，东墙实体始于 X = hw）
    const eastWallBox = new T.Box3(
      new T.Vector3(hw, 0.9625, -2.5),
      new T.Vector3(hw + 0.34, 2.90, 2.5),
    );
    const chairRailBox = isR55Arch
      ? new T.Box3(new T.Vector3(hw - 0.10, 0.971, 1.035), new T.Vector3(hw, 1.040, 2.84))
      : new T.Box3(new T.Vector3(2.8675, 0.9175, -2.1), new T.Vector3(2.9225, 0.9625, 2.1));
    const glassPaneBox = new T.Box3(
      new T.Vector3(isR55Arch ? hw + 0.14 : 2.86, 0.96, -0.17),
      new T.Vector3(isR55Arch ? hw + 0.20 : 2.96, 2.20, 0.87),
    );
    const pairs = [
      { pair: "vase_vs_album", ...gapBetween(vaseBodyBox, albumBox) },
      { pair: "vase_vs_eastWall", ...gapBetween(vaseBodyBox, eastWallBox) },
      { pair: "album_vs_eastWall", ...gapBetween(albumBox, eastWallBox) },
      { pair: "vase_vs_chairRail", ...gapBetween(vaseBodyBox, chairRailBox) },
      { pair: "album_vs_chairRail", ...gapBetween(albumBox, chairRailBox) },
      { pair: "vase_vs_windowGlass", ...gapBetween(vaseBodyBox, glassPaneBox) },
      { pair: "album_vs_windowGlass", ...gapBetween(albumBox, glassPaneBox) },
    ];
    if (mapBox) {
      pairs.push({ pair: "vase_vs_valleyMap", ...gapBetween(vaseBodyBox, mapBox) });
      pairs.push({ pair: "album_vs_valleyMap", ...gapBetween(albumBox, mapBox) });
    }
    const minClearanceCm = Math.min(...pairs.map((p) => p.distCm));
    const anyIntersection = pairs.some((p) => p.intersects);

    // 硬几何断言 1：相册底面与窗台顶面实际局部 Y 缝隙（mm）
    const sillTopLocalY = refs.sillTopY ?? 0.9625;
    const albumSillGapMm = +(Math.max(0, albumBox.min.y - sillTopLocalY) * 1000).toFixed(3);
    const albumSillSignedMm = +((albumBox.min.y - sillTopLocalY) * 1000).toFixed(3);

    // 硬几何断言 2：逐根遍历窗台花瓶内所有花枝茎顶点，确认 y ∈ [0.006, 0.215] 内 0 顶点越出玻璃内壁且无花纸入瓶
    let outOfVaseStemCount = 0;
    let totalCheckedStemVerts = 0;
    let maxStemRatioInNeck = 0;
    let hasWrapPaperInVase = false;
    let hasNeckRibbon = false;
    if (refs.bouquetSlotGroup) {
      refs.bouquetSlotGroup.traverse((n) => {
        if (n.name === "bouquet-wrap-group") hasWrapPaperInVase = true;
        if (n.name === "vase-neck-ribbon") hasNeckRibbon = true;
        if (!n.isMesh || !n.userData?.isVaseStem || !n.geometry?.attributes?.position) return;
        const pos = n.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          if (vy >= 0.006 && vy <= 0.215) {
            totalCheckedStemVerts++;
            const innerR = getVaseInnerRadius(vy);
            const r = Math.hypot(vx, vz);
            if (vy >= 0.148 && vy <= 0.215) {
              const ratio = r / Math.max(1e-5, innerR);
              if (ratio > maxStemRatioInNeck) maxStemRatioInNeck = ratio;
            }
            if (r > innerR) outOfVaseStemCount++;
          }
        }
      });
    }

    const vaseHeight = Math.max(0.05, vaseBodyBox.max.y - vaseBodyBox.min.y);
    const exposedHeight = Math.max(0, vaseWithBouquetBox.max.y - vaseBodyBox.max.y);
    const cabinExposedToVaseHeightRatio = +(exposedHeight / vaseHeight).toFixed(3);
    let hasRimFoliage = false;
    if (refs.bouquetSlotGroup) {
      refs.bouquetSlotGroup.traverse((o) => {
        if (o.name === "vase-rim-foliage") hasRimFoliage = true;
      });
    }

    return {
      anyIntersection,
      minClearanceCm: +minClearanceCm.toFixed(2),
      albumSillGapMm,
      albumSillSignedMm,
      outOfVaseStemCount,
      totalCheckedStemVerts,
      maxStemRatioInNeck: +maxStemRatioInNeck.toFixed(3),
      hasWrapPaperInVase,
      hasNeckRibbon,
      hasRimFoliage,
      cabinExposedToVaseHeightRatio,
      pairs,
      vaseBodyMin: [vaseBodyBox.min.x, vaseBodyBox.min.y, vaseBodyBox.min.z],
      vaseBodyMax: [vaseBodyBox.max.x, vaseBodyBox.max.y, vaseBodyBox.max.z],
      albumMin: [albumBox.min.x, albumBox.min.y, albumBox.min.z],
      albumMax: [albumBox.max.x, albumBox.max.y, albumBox.max.z],
      bouquetMeshCount: refs.bouquetSlotGroup ? refs.bouquetSlotGroup.children.length : 0,
      vaseWithBouquetMaxY: +vaseWithBouquetBox.max.y.toFixed(3),
    };
  }
  function getBouquetVaseCameraPose() {
    root.updateMatrixWorld(true);
    const fy = root.position.y;
    return {
      position: [1.96, fy + 1.24, 0.34],
      target: [2.74, fy + 1.04, 0.30],
    };
  }

  // ── Module B：碎纸照片树手办微距特写浮层 UI & 背面寄语编辑器绑定 ──────────
  const shredHudEl = getEl("shred-tree-hud");
  const shredProgressEl = getEl("shred-tree-progress");
  const shredUploadBtn = getEl("shred-upload-btn");
  const shredFileInput = getEl("shred-photo-input");
  const shredMsgBtn = getEl("shred-msg-btn");
  const shredShakeBtn = getEl("shred-shake-btn");
  const shredFlipBtn = getEl("shred-flip-btn");
  const shredRegrowBtn = getEl("shred-regrow-btn");
  const shredCloseBtn = getEl("shred-close-btn");
  const shredMsgModalEl = getEl("shred-msg-modal");
  const shredSalInput = getEl("shred-msg-salutation");
  const shredBodyInput = getEl("shred-msg-body");
  const shredSigInput = getEl("shred-msg-signature");
  const shredMsgSaveBtn = getEl("shred-msg-save");
  const shredMsgCancelBtn = getEl("shred-msg-cancel");

  let shredMsgOpen = false;
  let shredDragStart = null;
  let shredDraggedFlip = false;

  function syncShredHud(st) {
    const cur = st || shreddedTree.getState();
    const active = !!sharedState.shredTreeActive && root.visible;
    if (shredHudEl) {
      shredHudEl.classList.toggle("is-visible", active);
      shredHudEl.setAttribute("aria-hidden", active ? "false" : "true");
    }
    if (!active) return;
    if (shredProgressEl) {
      if (cur.state === "SHREDDING_BUILD") {
        shredProgressEl.textContent = "✨ 正在将照片碎纸化作满树彩叶…";
      } else if (cur.state === "REASSEMBLING") {
        shredProgressEl.textContent = "✨ 千片碎纸正在空中飞聚拼合明信片…";
      } else if (cur.state === "POSTCARD_VIEW") {
        shredProgressEl.textContent = cur.postcardFlipped
          ? "✉️ 明信片背面 · 点击或横向拖拽翻回照片正面"
          : "🖼️ 完整明信片 · 点击或横向拖拽翻面阅读背面寄语";
      } else {
        const isMobShred = typeof document !== "undefined" && document.body?.classList?.contains("is-mobile-touch");
        shredProgressEl.textContent = `${isMobShred ? "划动屏幕" : "划动鼠标"}摇散全部树叶 · ${cur.detachPercent}%`;
      }
    }
    if (shredFlipBtn) {
      shredFlipBtn.style.display = cur.state === "POSTCARD_VIEW" ? "inline-flex" : "none";
      shredFlipBtn.textContent = cur.postcardFlipped ? "🔄 翻回正面" : "🔄 翻看背面寄语";
    }
    if (shredShakeBtn) {
      shredShakeBtn.style.display = (cur.state === "IDLE_TREE" || cur.state === "SHAKING_DETACH") ? "inline-flex" : "none";
    }
  }
  onShredTreeStateProxy = syncShredHud;

  function setShredMsgModalOpen(open) {
    shredMsgOpen = !!open;
    if (shredMsgModalEl) {
      shredMsgModalEl.classList.toggle("is-visible", shredMsgOpen);
      shredMsgModalEl.setAttribute("aria-hidden", shredMsgOpen ? "false" : "true");
    }
    if (shredMsgOpen) {
      const m = shreddedTree.getState().message;
      if (shredSalInput) shredSalInput.value = m.salutation || "";
      if (shredBodyInput) shredBodyInput.value = m.body || "";
      if (shredSigInput) shredSigInput.value = m.signature || "";
    }
  }

  function setShredTreeInspect(active) {
    const next = !!active;
    if (next === sharedState.shredTreeActive && !next) return false;
    sharedState.shredTreeActive = next;
    if (next) {
      setTelescopeActive(false);
      setDiaryOpen(false);
      setSnowglobeOpen(false);
      if (typeof document !== "undefined" && document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      clearHoverHighlight();
      if (promptEl) promptEl.classList.remove("is-visible");
    } else {
      setShredMsgModalOpen(false);
    }
    shreddedTree.setInspectActive(next, camera);
    syncShredHud();
    if (typeof document !== "undefined") {
      document.body?.classList.toggle("is-shred-tree-open", next);
    }
    return sharedState.shredTreeActive;
  }

  shredUploadBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (shredFileInput) {
      shredFileInput.value = "";
      shredFileInput.click();
    }
  });
  shredFileInput?.addEventListener("change", (e) => {
    const f = e.target?.files?.[0];
    if (!f) return;
    shreddedTree.loadPhotoFromFile(f).then(() => {
      showToast("📷 新照片已滑入黄铜碎纸槽，长出全新色系的碎纸树！");
      syncShredHud();
    }).catch(() => {
      showToast("图片读取失败，请更换本地 JPG/PNG/WebP 图片");
    });
  });
  shredMsgBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setShredMsgModalOpen(true);
  });
  shredMsgCancelBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setShredMsgModalOpen(false);
  });
  shredMsgModalEl?.addEventListener("click", (e) => {
    if (e.target === shredMsgModalEl) setShredMsgModalOpen(false);
  });
  shredMsgSaveBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    shreddedTree.setPostcardMessage({
      salutation: shredSalInput?.value || "",
      body: shredBodyInput?.value || "",
      signature: shredSigInput?.value || "",
    }, true);
    setShredMsgModalOpen(false);
    showToast("✒️ 背面手写寄语已更新，翻转明信片即可阅读");
    if (shreddedTree.getState().state === "POSTCARD_VIEW" && !shreddedTree.getState().postcardFlipped) {
      shreddedTree.flipPostcard(true);
    }
  });
  let shredAutoShakeTimers = [];
  function clearShredAutoShake() {
    shredAutoShakeTimers.forEach((id) => clearTimeout(id));
    shredAutoShakeTimers = [];
  }
  shredShakeBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    clearShredAutoShake();
    // 三段顺滑轻摇自动落尽树叶并拼合完整明信片（避免点一次停在 42% 像卡住）
    shreddedTree.gentleShake(0.38, camera);
    syncShredHud();
    shredAutoShakeTimers.push(setTimeout(() => {
      shreddedTree.gentleShake(0.38, camera);
      syncShredHud();
    }, 320));
    shredAutoShakeTimers.push(setTimeout(() => {
      shreddedTree.gentleShake(0.45, camera);
      syncShredHud();
    }, 640));
  });
  shredFlipBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    shreddedTree.flipPostcard();
    syncShredHud();
  });
  shredRegrowBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    clearShredAutoShake();
    shreddedTree.regrowTree();
    syncShredHud();
  });
  shredCloseBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setShredTreeInspect(false);
  });

  function syncTelescopeHud() {
    const zTxt = telescopeState.zoom.toFixed(1);
    const isMobScope = typeof document !== "undefined" && document.body?.classList?.contains("is-mobile-touch");
    if (scopeZoomReadoutEl) scopeZoomReadoutEl.textContent = `放大倍率：${zTxt}×`;
    if (scopeTipEl) {
      scopeTipEl.textContent = isMobScope
        ? `放大倍率：${zTxt}× · 双指缩放 · 单指拖动微调 · 右上「返回」退出`
        : `放大倍率：${zTxt}× · 滚轮 / W S / +/- 缩放 · 拖动微调 · Esc 退出`;
    }
  }

  function setTelescopeZoom(nextZoom) {
    const z = Math.max(1.0, Math.min(8.0, Number(nextZoom) || 1.0));
    telescopeState.zoom = +z.toFixed(2);
    telescopeState.targetFov = +zoomToFov(telescopeState.zoom).toFixed(2);
    syncTelescopeHud();
    if (telescopeState.active && telescopeState.zoom >= 2.5 && !telescopeState.waveNotified) {
      telescopeState.waveNotified = true;
      showToast("✨ 圣诞老人好像发现你了，正举手向你招手呢！");
    }
    return telescopeState.zoom;
  }

  function showToast(msg) {
    const el = getEl("toast");
    if (!el || !msg) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  let papercraftHintTimer = null;

  let ledgerPendingOpenPage = null;
  let ledgerIframeLoaded = false;
  let ledgerIframeReady = false;
  function isStoryFreeMode() {
    if (window.__story?.getPlayMode) return window.__story.getPlayMode() === "free";
    if (window.__story?.isEnabled) return !window.__story.isEnabled();
    return window.__FSV_PLAY_MODE === "free";
  }

  function syncLedgerFreeModeToFrame() {
    if (!ledgerIframeEl?.contentWindow) return;
    const free = isStoryFreeMode();
    const unlockedArray = window.__story?.getState?.()?.bookPageUnlocked || null;
    try {
      ledgerIframeEl.contentWindow.postMessage({
        type: "fsv:ledger-free-mode",
        enabled: free,
        unlockedArray,
      }, "*");
    } catch (_) {}
  }

  if (ledgerIframeEl) {
    ledgerIframeEl.addEventListener("load", () => {
      ledgerIframeLoaded = true;
      if (ledgerBookOpen && ledgerIframeReady && ledgerPendingOpenPage !== null) {
        const idx = ledgerPendingOpenPage;
        ledgerPendingOpenPage = null;
        try { ledgerIframeEl.contentWindow?.postMessage({ type: "fsv:ledger-open-page", pageIdx: idx }, "*"); } catch (_) {}
      }
      if (ledgerBookOpen) {
        syncLedgerFreeModeToFrame();
        window.__story?.onLedgerOpened?.();
      }
    });
  }
  if (typeof window !== "undefined") {
    window.addEventListener("message", (ev) => {
      if (ev?.data?.type === "fsv:ledger-audio-cue") {
        const cue = ev.data.cue;
        if (cue === "ending_close") {
          window.__fsvAudio?.playEndingCue?.("close_book");
        } else if (cue === "ending_turn") {
          window.__fsvAudio?.playEndingCue?.("turn_page");
        } else if (cue) {
          window.__fsvAudio?.playLedgerCue?.(cue);
        }
      }
      if (ev?.data?.type === "fsv:ledger-ready") {
        ledgerIframeReady = true;
        if (ledgerBookOpen && ledgerPendingOpenPage !== null) {
          const idx = ledgerPendingOpenPage;
          ledgerPendingOpenPage = null;
          try { ledgerIframeEl?.contentWindow?.postMessage({ type: "fsv:ledger-open-page", pageIdx: idx }, "*"); } catch (_) {}
        }
        if (ledgerBookOpen) {
          syncLedgerFreeModeToFrame();
          window.__story?.onLedgerOpened?.();
        }
      }
    });
  }

  let ledgerLastTrigger = null;
  let ledgerVeilTimer = null;
  function setLedgerOpen(open, opts = {}) {
    const next = !!open;
    const targetPageIdx = Number.isInteger(opts?.pageIdx) ? opts.pageIdx : null;
    if (next === ledgerBookOpen && !next) return;
    const wasOpen = ledgerBookOpen;
    ledgerBookOpen = next;
    sharedState.diaryOpen = next;
    if (typeof window !== "undefined") {
      window.__papercraftBookOpen = next;
      window.__ledgerBookOpen = next;
    }
    const ledgerWrap = ensureFrameVeil(ledgerModalEl);
    if (ledgerVeilTimer) { clearTimeout(ledgerVeilTimer); ledgerVeilTimer = null; }
    if (next) {
      ledgerLastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ledgerWrap?.classList.add("is-loading-veil");
    }
    if (ledgerModalEl) {
      ledgerModalEl.classList.toggle("is-visible", next);
      ledgerModalEl.setAttribute("aria-hidden", next ? "false" : "true");
    }
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("is-ledger-open", next);
    }
    if (next) {
      if (sharedState.snowglobeOpen) setSnowglobeOpen(false);
      if (sharedState.shredTreeActive) setShredTreeInspect(false);
      if (telescopeState.active) setTelescopeActive(false);
      if (typeof document !== "undefined" && document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      if (ledgerIframeEl) {
        window.__story?.registerIframe?.(ledgerIframeEl);
        const freeNow = isStoryFreeMode();
        const curSrc = ledgerIframeEl.getAttribute("src");
        const curSrcdoc = ledgerIframeEl.getAttribute("srcdoc");
        const liftLedgerVeil = () => {
          if (ledgerVeilTimer) { clearTimeout(ledgerVeilTimer); ledgerVeilTimer = null; }
          ledgerWrap?.classList.remove("is-loading-veil");
        };
        if (!curSrcdoc && (!curSrc || curSrc === "about:blank")) {
          ledgerIframeLoaded = false;
          ledgerIframeReady = false;
          ledgerPendingOpenPage = targetPageIdx;
          let targetSrc = ledgerIframeEl.getAttribute("data-src") || "./ledger-book/index.html?v=20261224r50b5";
          if (freeNow && !/[?&]demo=all\b/.test(targetSrc)) {
            targetSrc += (targetSrc.includes("?") ? "&" : "?") + "demo=all";
          }
          ledgerIframeEl.addEventListener("load", liftLedgerVeil, { once: true });
          ledgerVeilTimer = setTimeout(liftLedgerVeil, 340);
          if (typeof window !== "undefined" && window.__LEDGER_HTML) {
            ledgerIframeEl.removeAttribute("src");
            ledgerIframeEl.setAttribute("srcdoc", window.__LEDGER_HTML);
          } else {
            ledgerIframeEl.setAttribute("src", targetSrc);
          }
        } else {
          ledgerVeilTimer = setTimeout(liftLedgerVeil, 110);
          if (targetPageIdx !== null) {
            if (ledgerIframeReady) {
              try { ledgerIframeEl.contentWindow?.postMessage({ type: "fsv:ledger-open-page", pageIdx: targetPageIdx }, "*"); } catch (_) {}
            } else {
              ledgerPendingOpenPage = targetPageIdx;
            }
          }
          syncLedgerFreeModeToFrame();
          window.__story?.onLedgerOpened?.();
        }
      }
      setTimeout(() => {
        try { ledgerIframeEl?.contentWindow?.focus?.(); } catch (_) {}
      }, 80);
      clearHoverHighlight();
      if (promptEl) promptEl.classList.remove("is-visible");
    } else if (wasOpen) {
      ledgerWrap?.classList.remove("is-loading-veil");
      ledgerPendingOpenPage = null;
      window.__story?.onLedgerClosed?.();
      finishOverlayClose(ledgerIframeEl);
      window.__fsvSeamless?.returnFromDive?.();
      if (ledgerLastTrigger && document.contains(ledgerLastTrigger)) {
        try { ledgerLastTrigger.focus({ preventScroll: true }); } catch (_) {}
        ledgerLastTrigger = null;
      }
    }
  }

  let papercraftLoadHintTimer = null;
  function setDiaryOpen(open) {
    if (open && ledgerBookOpen) setLedgerOpen(false);
    const next = !!open;
    const wasOpen = !!sharedState.diaryOpen;
    if (!next && !wasOpen) {
      if (diaryModalEl) {
        diaryModalEl.classList.remove("is-visible");
        diaryModalEl.setAttribute("aria-hidden", "true");
      }
      if (papercraftHintEl) papercraftHintEl.hidden = true;
      window.__fsvSeamless?.cancelDive?.();
      return;
    }
    sharedState.diaryOpen = next;
    if (typeof window !== "undefined") {
      window.__papercraftBookOpen = next;
    }
    window.__fsvAudio?.setExternalOverlay?.("papercraft", next);
    if (diaryModalEl) {
      diaryModalEl.classList.toggle("is-visible", next);
      diaryModalEl.setAttribute("aria-hidden", next ? "false" : "true");
    }
    const pcWrap = diaryModalEl?.querySelector?.(".papercraft-frame-wrap");
    if (next) {
      if (sharedState.snowglobeOpen) setSnowglobeOpen(false);
      if (sharedState.shredTreeActive) setShredTreeInspect(false);
      if (telescopeState.active) setTelescopeActive(false);
      // 打开立体书时自动释放指针锁定，懒加载 iframe 并暂停主场景 3D 渲染省 GPU
      if (typeof document !== "undefined" && document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      if (papercraftIframeEl) {
        window.__story?.registerIframe?.(papercraftIframeEl);
        const currentSrc = papercraftIframeEl.getAttribute("src");
        const currentSrcdoc = papercraftIframeEl.getAttribute("srcdoc");
        if (!currentSrcdoc && (!currentSrc || currentSrc === "about:blank")) {
          const targetSrc = papercraftIframeEl.getAttribute("data-src") || "./snow-valley-papercraft/index.html?v=20261225r51b6";
          if (typeof window !== "undefined" && window.__PC_HTML) {
            papercraftIframeEl.removeAttribute("src");
            papercraftIframeEl.setAttribute("srcdoc", window.__PC_HTML);
          } else {
            papercraftIframeEl.setAttribute("src", appendModeToUrl(targetSrc));
          }
        } else {
          try { papercraftIframeEl.contentWindow?.postMessage({ type: "papercraft-visibility", visible: true }, "*"); } catch (_) {}
        }
        // 加载看门狗：iframe 若 12s 内仍未就绪（或加载失败），给出可见提示与兜底入口
        if (papercraftHintEl) papercraftHintEl.hidden = false;
        if (papercraftHintTimer) clearTimeout(papercraftHintTimer);
        papercraftHintTimer = setTimeout(() => {
          if (!sharedState.diaryOpen) {
            if (papercraftHintEl) papercraftHintEl.hidden = true;
            return;
          }
          let ready = false;
          try {
            const w = papercraftIframeEl.contentWindow;
            ready = !!(w && w.__papercraftCabin);
          } catch (_) {
            ready = true; // 跨域（例如离线单文件 srcdoc 受限）时不误报
          }
          if (!ready && papercraftHintEl) papercraftHintEl.hidden = false;
          else if (ready && papercraftHintEl) papercraftHintEl.hidden = true;
        }, 12000);
      }
      setTimeout(() => {
        if (!sharedState.diaryOpen) return;
        try { papercraftIframeEl?.contentWindow?.focus?.(); } catch (_) {}
      }, 80);
      clearHoverHighlight();
      if (promptEl) promptEl.classList.remove("is-visible");
    } else {
      if (papercraftHintTimer) {
        clearTimeout(papercraftHintTimer);
        papercraftHintTimer = null;
      }
      if (papercraftLoadHintTimer) {
        clearTimeout(papercraftLoadHintTimer);
        papercraftLoadHintTimer = null;
      }
      pcWrap?.classList.remove("is-loading-veil");
      if (papercraftHintEl) papercraftHintEl.hidden = true;
      try { papercraftIframeEl?.contentWindow?.postMessage({ type: "papercraft-visibility", visible: false }, "*"); } catch (_) {}
      window.__story?.onPapercraftClosed?.();
      finishOverlayClose(papercraftIframeEl);
      window.__fsvSeamless?.forceClearVeil?.();
      window.__fsvSeamless?.returnFromDive?.();
    }
  }

  function setTelescopeActive(active) {
    const next = !!active;
    if (next === telescopeState.active) return;
    telescopeState.active = next;
    sharedState.telescopeActive = next;
    telescopeState.dragging = false;
    if (next) {
      telescopeState.yawOffset = 0;
      telescopeState.pitchOffset = 0;
      telescopeState.waveNotified = false;
      setTelescopeZoom(1.8);
      setDiaryOpen(false);
      if (typeof document !== "undefined" && document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      clearHoverHighlight();
      // 触发望远镜导演彩蛋：立即调度天空圣诞老人到视野正前方并挥手 + 伴随 3 颗璀璨流星
      if (typeof window !== "undefined") {
        window.__merged?.onTelescopeMode?.(true);
      }
      const fb = "🔭 望远镜已对准北岭夜空 · 滚动滚轮或按 W/S 放大看圣诞老人招手！";
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger("telescope", { keyPoint: "telescope", fallback: fb });
      } else {
        showToast(fb);
      }
    } else if (typeof window !== "undefined") {
      window.__merged?.onTelescopeMode?.(false);
    }
    if (scopeOverlayEl) scopeOverlayEl.classList.toggle("is-visible", next);
    if (typeof document !== "undefined") {
      document.body?.classList.toggle("is-telescope-open", next);
    }
    const uiLayerEl = typeof document !== "undefined" ? document.querySelector(".ui-layer") : null;
    if (uiLayerEl) uiLayerEl.classList.toggle("is-scope-hidden", next);
    if (promptEl && next) promptEl.classList.remove("is-visible");
  }

  if (papercraftIframeEl) {
    papercraftIframeEl.addEventListener("load", () => {
      if (!papercraftHintEl) return;
      if (papercraftLoadHintTimer) clearTimeout(papercraftLoadHintTimer);
      papercraftLoadHintTimer = setTimeout(() => {
        papercraftLoadHintTimer = null;
        if (!sharedState.diaryOpen) {
          papercraftHintEl.hidden = true;
          return;
        }
        let ready = false;
        try {
          const w = papercraftIframeEl.contentWindow;
          ready = !!(w && w.__papercraftCabin);
        } catch (_) {
          ready = true;
        }
        papercraftHintEl.hidden = ready;
      }, 1200);
    });
    papercraftIframeEl.addEventListener("error", () => {
      if (papercraftHintEl && sharedState.diaryOpen) papercraftHintEl.hidden = false;
    });
  }

  if (papercraftCloseBtn) {
    papercraftCloseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setDiaryOpen(false);
    });
  }
  if (diaryModalEl) {
    diaryModalEl.addEventListener("click", (e) => {
      if (e.target === diaryModalEl) setDiaryOpen(false);
    });
  }
  if (ledgerCloseBtn) {
    ledgerCloseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setLedgerOpen(false);
    });
  }
  if (ledgerModalEl) {
    ledgerModalEl.addEventListener("click", (e) => {
      if (e.target === ledgerModalEl) setLedgerOpen(false);
    });
  }
  if (typeof window !== "undefined") {
    window.addEventListener("message", (event) => {
      if (event.data && (event.data.type === "close-papercraft" || event.data.type === "close-papercraft-book")) {
        setDiaryOpen(false);
      }
      if (event.data && event.data.type === "fsv:close-ledger-book") {
        setLedgerOpen(false);
      }
    });
  }

  const invoke = (target, name, ...args) => {
    if (target && typeof target[name] === "function") return target[name](...args);
    return undefined;
  };

  function setFireLevel(level, silent = false, heatPulse = false) {
    const clamped = Math.max(1, Math.min(3, Math.round(level)));
    sharedState.fireLevel = clamped;
    fireDecayTimer = 0;
    invoke(fireplace, "setFireLevel", clamped);
    invoke(outside, "setFireHeat", clamped, heatPulse);
    invoke(table, "setFireHeat", clamped);
    lighting.setFireLevel(clamped);
    audio.setFireLevel(clamped);
    if (!silent) {
      const fireId = clamped === 1 ? "fireplace_low" : clamped === 2 ? "fireplace_med" : "fireplace_high";
      const fb = `壁炉火势：${FIRE_LEVEL_NAMES[clamped]}`;
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger(fireId, { keyPoint: "fireplace", fallback: fb });
      } else {
        showToast(fb);
      }
    }
  }

  function addFirewood() {
    const next = sharedState.fireLevel < 3 ? sharedState.fireLevel + 1 : 3;
    setFireLevel(next, true, true);
    invoke(fireplace, "triggerAddLog");
    lighting.setFireFlare();
    if (!state.fireSound) {
      state.fireSound = true;
      lighting.setFireSound(true);
      audio.setFire(true);
    }
    audio.unlock().then((r) => r && audio.playAddLog());
    const fireId = next === 1 ? "fireplace_low" : next === 2 ? "fireplace_med" : "fireplace_high";
    const fb = next === 3 ? "添入干桦木 · 旺火映暖木屋，窗霜加速融化" : `添入一块木柴 · 火势升至${FIRE_LEVEL_NAMES[next]}`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger(fireId, { keyPoint: "fireplace", fallback: fb });
    } else {
      showToast(fb);
    }
  }

  function setCurtainsOpen(open, silent = false) {
    sharedState.curtainsOpen = !!open;
    invoke(outside, "setCurtainsOpen", sharedState.curtainsOpen);
    lighting.setCurtainsOpen(sharedState.curtainsOpen);
    if (!silent) {
      audio.unlock().then((r) => r && audio.playWipe());
      const cid = sharedState.curtainsOpen ? "window_curtain_open" : "window_curtain_close";
      const fb = sharedState.curtainsOpen ? "已拉开窗帘 · 窗外极光与雪色映入屋内" : "已合上亚麻窗帘 · 屋内更加温暖静谧";
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger(cid, { keyPoint: "window", fallback: fb });
      } else {
        showToast(fb);
      }
    }
  }

  function setLightZone(zone, on, silent = false) {
    const val = !!on;
    sharedState.lights[zone] = val;
    if (zone === "chandelier") {
      invoke(room, "setChandelierOn", val);
      lighting.setChandelierOn(val);
    } else if (zone === "lamp") {
      invoke(table, "setLampOn", val);
      lighting.setLampOn(val);
    } else if (zone === "tree") {
      invoke(tree, "setLightsOn", val);
      lighting.setTreeLightsOn(val);
    }
    if (!silent) {
      audio.unlock().then((r) => r && audio.playSwitch());
      const names = { chandelier: "锻铁吊灯", lamp: "台灯与落地灯", tree: "圣诞树串灯" };
      const lid = zone === "chandelier" ? "light_chandelier" : zone === "lamp" ? "light_lamp" : "light_tree";
      const fb = `${names[zone]}${val ? "已点亮" : "已关闭"}`;
      if (window.__story?.isEnabled?.() && val) {
        window.__story.trigger(lid, { fallback: fb });
      } else {
        showToast(fb);
      }
    }
  }

  // 室内黑胶正在播放徽章（点击唱片封套换碟时显示，可快捷下一张 / 抬针暂停）
  let vinylHudEl = null;
  let vinylHudTitleEl = null;
  let vinylHudDotEl = null;
  if (typeof document !== "undefined") {
    vinylHudEl = document.createElement("div");
    vinylHudEl.id = "vinyl-now-playing";
    vinylHudEl.className = "vinyl-now-playing";
    vinylHudEl.setAttribute("aria-hidden", "true");
    vinylHudEl.innerHTML =
      '<span id="vinyl-hud-dot" class="vinyl-hud-dot" aria-hidden="true"><span class="vinyl-hud-art"></span></span>' +
      '<span id="vinyl-hud-title" class="vinyl-hud-title"></span>' +
      '<button type="button" id="vinyl-hud-next" class="vinyl-hud-btn">下一张</button>' +
      '<button type="button" id="vinyl-hud-stop" class="vinyl-hud-btn vinyl-hud-btn-stop">抬针</button>';
    document.body.appendChild(vinylHudEl);
    vinylHudTitleEl = vinylHudEl.querySelector("#vinyl-hud-title");
    vinylHudDotEl = vinylHudEl.querySelector("#vinyl-hud-dot");
    vinylHudEl.querySelector("#vinyl-hud-next")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const metas = audio.getTrackMetadata();
      const next = (sharedState.gramophoneTrack + 1) % metas.length;
      selectGramophoneTrack(next);
    });
    vinylHudEl.querySelector("#vinyl-hud-stop")?.addEventListener("click", (e) => {
      e.stopPropagation();
      stopGramophone();
    });
  }

  function syncVinylHud() {
    if (!vinylHudEl) return;
    const playing = root.visible && sharedState.gramophoneTrack >= 0 && state.musicBox;
    vinylHudEl.classList.toggle("is-visible", playing);
    vinylHudEl.setAttribute("aria-hidden", playing ? "false" : "true");
    if (playing) {
      const meta = audio.getTrackMetadata()[sharedState.gramophoneTrack];
      if (meta) {
        if (vinylHudTitleEl) vinylHudTitleEl.textContent = `${meta.name} · ${meta.subtitle}`;
        if (vinylHudDotEl) {
          const artEl = vinylHudDotEl.querySelector(".vinyl-hud-art");
          if (artEl) {
            if (meta.coverUrl) {
              artEl.style.backgroundImage = `url("${meta.coverUrl}")`;
              artEl.style.backgroundColor = "#1a1410";
            } else {
              artEl.style.backgroundImage = "";
              artEl.style.backgroundColor = `#${meta.labelColor.toString(16).padStart(6, "0")}`;
            }
          }
        }
      }
    }
  }

  function stopGramophone(silent = false) {
    sharedState.gramophoneTrack = -1;
    state.musicBox = false;
    invoke(room, "setGramophonePlaying", false, null);
    invoke(table, "setMusicBox", false);
    audio.stopMusicBox();
    syncVinylHud();
    if (!silent) showToast("🎵 留声机已抬起唱针暂停播放");
  }

  function selectGramophoneTrack(trackIndex, { toggleIfSame = true, silent = false } = {}) {
    const metas = audio.getTrackMetadata();
    const idx = ((trackIndex % metas.length) + metas.length) % metas.length;
    if (toggleIfSame && sharedState.gramophoneTrack === idx && state.musicBox) {
      stopGramophone(silent);
      return -1;
    }
    const wasPlaying = !!(state.musicBox && sharedState.gramophoneTrack >= 0);
    const meta = metas[idx];
    sharedState.gramophoneTrack = idx;
    state.musicBox = true;
    invoke(room, "setGramophonePlaying", true, meta);
    invoke(table, "setMusicBox", true);
    audio.unlock().then((r) => {
      if (!r) return;
      audio.playNeedleDrop?.();
      audio.startTrack(idx, true, true);
    });
    syncVinylHud();
    if (!silent) {
      const gid = wasPlaying ? "gramophone_switch" : "gramophone_play";
      const fb = `💿 已换上黑胶《${meta.name}》（${meta.subtitle}）`;
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger(gid, { fallback: fb });
      } else {
        showToast(fb);
      }
    }
    return idx;
  }

  const vinylShelf = createVinylShelf({
    getTracks: () => audio.getTrackMetadata(),
    getCurrentTrackIndex: () => (state.musicBox ? sharedState.gramophoneTrack : -1),
    onSelectTrack: (idx) => selectGramophoneTrack(idx, { toggleIfSame: false }),
    onStopTrack: () => stopGramophone(false),
  });
  const paperNote = createCrumpledPaperNote();
  if (typeof window !== "undefined") {
    window.addEventListener("message", (ev) => {
      if (ev?.data?.type === "fsv:open-paper-note") {
        paperNote?.open(ev.data.payload || {});
      }
    });
  }

  function cycleGramophone() {
    const metas = audio.getTrackMetadata();
    const next = sharedState.gramophoneTrack + 1;
    if (next >= metas.length) {
      stopGramophone(false);
    } else {
      selectGramophoneTrack(next, { toggleIfSame: false });
    }
  }

  audio.onMusicEnded = () => {
    state.musicBox = false;
    sharedState.gramophoneTrack = -1;
    invoke(room, "setGramophonePlaying", false, null);
    invoke(table, "setMusicBox", false);
    syncVinylHud();
  };

  function sparkle() {
    invoke(table, "triggerStarlight");
    audio.unlock().then((ready) => ready && audio.chime());
  }

  function warmGlow() {
    state.warmGlow = true;
    warmGlowLeft = 3.2;
    invoke(table, "triggerStarlight");
  }

  function toggleFireSound() {
    state.fireSound = !state.fireSound;
    lighting.setFireSound(state.fireSound);
    audio.setFire(state.fireSound);
    if (state.fireSound) audio.unlock();
  }

  function setMusicBox(next) {
    state.musicBox = next;
    sharedState.gramophoneTrack = next ? 0 : -1;
    invoke(table, "setMusicBox", next);
    invoke(room, "setGramophonePlaying", next);
    if (next) {
      audio.unlock().then((ready) => ready && audio.startTrack(0, false));
    } else {
      audio.stopMusicBox();
    }
  }

  function toggleMusicBox() {
    setMusicBox(!state.musicBox);
  }

  function setSnowHat(next) {
    state.snowHat = next;
    invoke(table, "setHat", next);
    invoke(outside, "setSnowDensity", next);
    if (next) audio.unlock().then((ready) => ready && audio.bell());
  }

  function toggleSnowHat() {
    setSnowHat(!state.snowHat);
  }

  function gift() {
    const pick = Math.floor(Math.random() * 3);
    if (pick === 0) {
      invoke(tree, "triggerStar");
      invoke(tree, "flashLights");
    } else if (pick === 1) {
      invoke(fireplace, "jumpCandles");
      invoke(table, "jumpCandle");
    } else {
      invoke(table, "nodNutcracker");
      invoke(table, "triggerStarlight");
    }
  }

  function handleAction(action) {
    switch (action) {
      case "starlight": sparkle(); break;
      case "warmglow": warmGlow(); break;
      case "santa-hat": toggleSnowHat(); break;
      case "fire-sound": toggleFireSound(); break;
      case "musicbox": toggleMusicBox(); break;
      case "gift": gift(); break;
      default: break;
    }
    return action;
  }

  let lastInteractAction = "";
  let lastInteractAt = 0;
  function interactWithScene(action, hit = null) {
    // 280ms 同动作防重入保护（window-frost 连续擦霜除外），杜绝手机端一次点击误触发两次开关回弹
    const nowAct = performance.now();
    if (action !== "window-frost" && action === lastInteractAction && (nowAct - lastInteractAt) < 280) {
      return action;
    }
    lastInteractAction = action;
    lastInteractAt = nowAct;
    switch (action) {
      case "add-firewood":
        addFirewood();
        break;
      case "window-frost": {
        const uv = hit?.uv || { x: 0.5, y: 0.5 };
        const count = invoke(outside, "wipeFrost", uv.x, uv.y) || 0;
        sharedState.frostWipes = count;
        audio.unlock().then((r) => r && audio.playWipe());
        if (count === 1) {
          const fb = "擦开了窗上的冰霜 · 按住拖动可继续擦拭";
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger("window_frost", { keyPoint: "window", fallback: fb });
          } else {
            showToast(fb);
          }
        }
        break;
      }
      case "toggle-curtains":
        setCurtainsOpen(!sharedState.curtainsOpen);
        break;
      case "gramophone":
        if (vinylShelf) {
          vinylShelf.open();
        } else {
          cycleGramophone();
        }
        break;
      case "vinyl-record-0":
        selectGramophoneTrack(0);
        break;
      case "vinyl-record-1":
        selectGramophoneTrack(1);
        break;
      case "vinyl-record-2":
        selectGramophoneTrack(2);
        break;
      case "vinyl-record-3":
        selectGramophoneTrack(3);
        break;
      case "telescope":
        setTelescopeActive(!telescopeState.active);
        break;
      case "snowglobe": {
        invoke(fireplace, "shakeSnowGlobe");
        audio.unlock().then((ready) => ready && audio.bell());
        if (typeof window !== "undefined" && (window.__HERO_GLB_ASSETS || window.location.protocol === "file:") && !window.__SNOWGLOBE_HTML && !window.__SG_HTML) {
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger("crystal_ball", { fallback: "❄️ 水晶球内飘起冬夜细雪" });
          } else {
            showToast("❄️ 水晶球内飘起冬夜细雪（360° 独立水晶球页请通过在线版或本地服务打开）");
          }
        } else {
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger("crystal_ball");
          }
          if (!sharedState.snowglobeOpen && hit?.point && window.__fsvSeamless?.diveToPoint) {
            window.__fsvSeamless.diveToPoint(hit.point, {
              kind: "globe",
              targetFov: 35,
              durationMs: 340,
              onApex: () => setSnowglobeOpen(true),
            });
          } else {
            setSnowglobeOpen(!sharedState.snowglobeOpen);
          }
        }
        break;
      }
      case "toggle-chandelier":
        setLightZone("chandelier", !sharedState.lights.chandelier);
        break;
      case "toggle-lamp":
        setLightZone("lamp", !sharedState.lights.lamp);
        break;
      case "toggle-tree-lights": {
        const res = invoke(tree, "cycleLightMode");
        audio.unlock().then((r) => r && audio.playSwitch());
        const fb = `🎄 室内圣诞树灯光模式：${res?.name || "彩色欢快闪烁"}`;
        if (window.__story?.isEnabled?.()) {
          window.__story.trigger("light_tree", { fallback: fb });
        } else {
          showToast(fb);
        }
        break;
      }
      case "pet-cat": {
        invoke(fireplace, "petCat");
        audio.unlock().then((r) => r && audio.playCatPurr());
        const fb = "🐱 壁炉前的小橘猫发出满足温柔的呼噜声……";
        if (window.__story?.isEnabled?.()) window.__story.trigger("cat_pet", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "play-yarn": {
        invoke(fireplace, "playYarn");
        audio.unlock().then((r) => r && audio.playCatPurr());
        const fb = "🧶 毛线球滚出又弹回，小橘猫立刻抬头目送并欢快甩尾撒娇！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("cat_yarn", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "feed-cat": {
        invoke(fireplace, "feedCat");
        audio.unlock().then((r) => r && audio.playCatPurr());
        const fb = "🐟 小橘猫闻到小鱼干香气，满足地蹭了蹭暖垫呼噜大作！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("cat_feed", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "pour-kettle": {
        invoke(fireplace, "pourKettle");
        invoke(table, "refillCocoa");
        audio.unlock().then((r) => r && audio.playSip());
        const fb = "☕ 滚烫的铸铁水壶冒出浓郁白气，已为茶几上的热可可满满续杯！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("kettle", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "roast-chestnuts": {
        invoke(fireplace, "roastChestnuts");
        audio.unlock().then((r) => r && audio.playFireCrackle(1.25));
        const fb = "🌰 炉边烤盘里的板栗泛起暖红微光，发出清脆“啪嗒”爆壳甜香！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("chestnuts", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "stocking-surprise": {
        invoke(fireplace, "triggerStockings");
        audio.unlock().then((r) => r && audio.playStockingBurst());
        const fb = "🧦 圣诞袜欢快摇晃，袜口喷涌出缤纷金色星火与彩纸糖果！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("stockings", { keyPoint: "stockings", fallback: fb });
        else showToast(fb);
        break;
      }
      case "carousel": {
        const on = invoke(table, "toggleCarousel");
        if (on) {
          const curYear = window.__story?.getState?.()?.year || 1;
          window.__fsvAudio?.playMusicBoxYouAndMe?.(curYear);
          const fb = curYear >= 4
            ? "🎠 旋转木马音乐盒响起完整的《You and Me》旋律，缺掉的音终于补齐了"
            : "🎠 迷你圣诞旋转木马轻声转动，《You and Me》的八音盒里似乎还少着几个音";
          if (window.__story?.isEnabled?.()) window.__story.trigger("music_box", { fallback: fb });
          else showToast(fb);
        } else {
          showToast("🎠 旋转木马音乐盒已轻轻停下");
        }
        break;
      }
      case "jack-in-box": {
        const opening = invoke(table, "toggleJackInBox", false);
        audio.unlock().then((r) => r && audio.playJackWindAndPop(opening));
        const fb = opening ? "🎁 发条咔哒上弦——一只软萌弹簧白兔猛然蹦了出来！" : "🎁 轻轻把弹簧白兔按回复古木盒里盖好";
        if (window.__story?.isEnabled?.() && opening) window.__story.trigger("jack_box", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "drink-cocoa": {
        const res = invoke(table, "sipCocoa") || {};
        audio.unlock().then((r) => r && audio.playSip());
        if (warmVigEl) {
          warmVigEl.classList.add("is-visible");
          if (warmVigTimer) window.clearTimeout(warmVigTimer);
          warmVigTimer = window.setTimeout(() => warmVigEl.classList.remove("is-visible"), 1500);
        }
        const fb = res.refilled
          ? "已为你重新斟满一杯热气腾腾的肉桂热可可"
          : res.sips >= 3
            ? "最后一口浓郁热可可下肚，暖意流遍全身，稍候为你自动续满"
            : COCOA_QUOTES[cocoaQuoteIdx++ % COCOA_QUOTES.length];
        if (window.__story?.isEnabled?.()) {
          window.__story.trigger("cocoa", { fallback: fb });
        } else {
          showToast(fb);
        }
        break;
      }
      case "open-diary":
        audio.unlock().then((r) => r && audio.playWipe());
        if (!sharedState.diaryOpen && hit?.point && window.__fsvSeamless?.diveToPoint) {
          window.__fsvSeamless.diveToPoint(hit.point, {
            kind: "book",
            targetFov: 36,
            durationMs: 340,
            onApex: () => setDiaryOpen(true),
          });
        } else {
          setDiaryOpen(!sharedState.diaryOpen);
        }
        break;
      case "open-ledger-book":
        audio.unlock().then((r) => r && audio.playWipe());
        if (!ledgerBookOpen && hit?.point && window.__fsvSeamless?.diveToPoint) {
          window.__fsvSeamless.diveToPoint(hit.point, {
            kind: "book",
            targetFov: 36,
            durationMs: 340,
            onApex: () => setLedgerOpen(true),
          });
        } else {
          setLedgerOpen(!ledgerBookOpen);
        }
        break;
      case "clock-chime": {
        invoke(fireplace, "chimeClock");
        audio.unlock().then((r) => r && audio.playClockChime());
        const fb = "机械摆钟敲响沉稳的冬夜整点报时";
        if (window.__story?.isEnabled?.()) window.__story.trigger("clock", { keyPoint: "clock", fallback: fb });
        else showToast(fb);
        break;
      }
      case "tree-star": {
        invoke(tree, "triggerStar");
        invoke(tree, "flashLights");
        audio.unlock().then((ready) => ready && audio.chime());
        const fb = "圣诞树顶星绽放出一阵暖金微光";
        if (window.__story?.isEnabled?.()) window.__story.trigger("tree_star", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "candle":
        invoke(fireplace, "jumpCandles");
        invoke(table, "jumpCandle");
        if (window.__story?.isEnabled?.()) window.__story.trigger("candle");
        break;
      case "nutcracker": {
        invoke(table, "nodNutcracker");
        audio.unlock().then((r) => r && audio.playNutcrackerMarch());
        const fb = "💂 胡桃夹子士兵咔哒开合下巴，举起权杖向你行军礼！";
        if (window.__story?.isEnabled?.()) window.__story.trigger("nutcracker", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "musicbox-object": {
        toggleMusicBox();
        const fb = state.musicBox ? "胡桃木八音盒流淌出清脆旋律" : "八音盒已静静停下";
        if (window.__story?.isEnabled?.() && state.musicBox) window.__story.trigger("music_box", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "table-gift": {
        invoke(table, "triggerStarlight");
        audio.unlock().then((ready) => ready && audio.chime());
        const fb = "礼盒轻启，迸出一片温暖的金色星光";
        if (window.__story?.isEnabled?.()) window.__story.trigger("gift_box", { fallback: fb });
        else showToast(fb);
        break;
      }
      case "popup-book":
        setDiaryOpen(true);
        break;
      case "cookies":
        if (window.__story?.isEnabled?.()) {
          audio.unlock().then((r) => r && audio.playSip());
          window.__story.trigger("cookies", { fallback: "姜饼曲奇带着肉桂甜香，温牛奶还冒着热气" });
        } else {
          interactWithScene("drink-cocoa");
        }
        break;
      case "shredded-photo-tree":
        setShredTreeInspect(true);
        audio.unlock().then((r) => r && audio.playPaperRustle?.(0.35));
        if (window.__story?.isEnabled?.()) window.__story.trigger("shredded_tree");
        break;
      case "open-bouquet-studio":
        setBouquetOpen(true);
        break;
      default:
        break;
    }
    return action;
  }

  // ── 射线检测 + 柔和悬停高亮 + 准星与提示条 ────────────────────────────────
  const savedEmissive = new Map();
  let hoveredRoot = null;
  let hoveredAction = null;
  let isWipingFrost = false;
  let downPos = null;

  function clearHoverHighlight() {
    for (const [mat, prev] of savedEmissive.entries()) {
      mat.emissive.copy(prev.color);
      mat.emissiveIntensity = prev.intensity;
    }
    savedEmissive.clear();
    hoveredRoot = null;
    hoveredAction = null;
    invoke(room, "setHoveredVinyl", -1);
    if (crosshairEl) crosshairEl.classList.remove("is-hover");
    if (promptEl) promptEl.classList.remove("is-visible");
  }

  function applyHoverHighlight(targetObj, action) {
    if (targetObj === hoveredRoot && action === hoveredAction) return;
    clearHoverHighlight();
    hoveredRoot = targetObj;
    hoveredAction = action;
    if (typeof action === "string" && action.startsWith("vinyl-record-")) {
      const vIdx = Number(action.slice("vinyl-record-".length));
      if (Number.isInteger(vIdx)) invoke(room, "setHoveredVinyl", vIdx);
    }
    if (targetObj && action !== "window-frost") {
      targetObj.traverse((node) => {
        if (!node.isMesh || !node.material || Array.isArray(node.material)) return;
        const m = node.material;
        if (!m.emissive || m.isShaderMaterial || savedEmissive.has(m)) return;
        savedEmissive.set(m, { color: m.emissive.clone(), intensity: m.emissiveIntensity ?? 1 });
        if (m.emissive.getHex() === 0x000000) m.emissive.setHex(0x6e4a22);
        m.emissiveIntensity = Math.min(1.15, (m.emissiveIntensity ?? 0) + 0.24);
      });
    }
    if (crosshairEl) crosshairEl.classList.add("is-hover");
    if (promptEl && INTERACTION_PROMPTS[action]) {
      const rawPrompt = INTERACTION_PROMPTS[action];
      const isMob = typeof document !== "undefined" && document.body?.classList?.contains("is-mobile-touch");
      promptEl.textContent = isMob ? rawPrompt.replace(/^(?:左键\s*\/\s*E|按住左键\s*\/\s*拖动|按\s*E)\s*·\s*/i, "") : rawPrompt;
      promptEl.classList.add("is-visible");
    }
  }

  function mapClientXY(clientX, clientY) {
    const rawW = window.innerWidth || 1;
    const rawH = window.innerHeight || 1;
    if (typeof window !== "undefined" && window.__virtualLandscape && rawH > rawW + 20) {
      return { x: clientY, y: rawW - clientX, w: rawH, h: rawW };
    }
    return { x: clientX, y: clientY, w: rawW, h: rawH };
  }

  function pickDetailed(clientX, clientY, useCenter = false) {
    syncAsyncInteractives();
    const cam = camera || (typeof window !== "undefined" && window.__dbg && window.__dbg.camera);
    if (!cam || interactives.length === 0) return null;
    if (useCenter) {
      pointer.set(0, 0);
    } else {
      const m = mapClientXY(clientX, clientY);
      pointer.set((m.x / m.w) * 2 - 1, -(m.y / m.h) * 2 + 1);
    }
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(interactives, true);
    for (const hit of hits) {
      if (hit.distance > 5.2) continue;
      if (hit.object.isPoints || hit.object.isSprite) continue;
      let vis = true;
      for (let p = hit.object; p; p = p.parent) {
        if (!p.visible) { vis = false; break; }
      }
      if (!vis) continue;
      let current = hit.object;
      while (current) {
        if (current.userData && current.userData.interaction) {
          const act = current.userData.interaction;
          // 降低烛火交互触发距离（仅近距 <= 2.35m 且精确瞄准烛台实体时触发，杜绝误抢壁炉台水晶球/时钟）
          if (act === "candle" && hit.distance > 2.35) break;
          return { action: act, object: current, hit };
        }
        current = current.parent;
      }
    }
    return null;
  }

  function pick(clientX, clientY) {
    const res = pickDetailed(clientX, clientY, false);
    return res ? res.action : null;
  }

  const isDesktopPointerLocked = () => !!(
    (typeof document !== "undefined" && document.pointerLockElement)
    || (typeof window !== "undefined" && window.__dbg?.isPointerLocked?.())
  );
  const isMobileTouchIndoor = () => !!(typeof document !== "undefined" && document.body?.classList?.contains("is-mobile-touch"));
  const isCenterAimMode = () => isDesktopPointerLocked() || isMobileTouchIndoor();
  const CABIN_UI_BLOCK_SEL = "button, a, input, textarea, select, .control-dock, .topbar, .diary-modal, #snowglobe-modal, #bouquet-studio-modal, .bouquet-modal, #mobile-hud, .mobile-hud, .vinyl-now-playing, .shred-tree-hud, .shred-msg-modal, .gesture-panel, #campfire-roast-panel, #christmas-postbox-modal, #postbox-wechat-jump-bar, .fsv-bookmark-dock, .fsv-paper-note-wrap, .fsv-record-label";

  function refreshCenterHover() {
    if (!root.visible || telescopeState.active || sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.shredTreeActive || sharedState.bouquetOpen) {
      clearHoverHighlight();
      return null;
    }
    const res = pickDetailed(0, 0, true);
    if (res) applyHoverHighlight(res.object, res.action);
    else clearHoverHighlight();
    return res;
  }

  function interactCenter() {
    if (!root.visible || telescopeState.active || sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.shredTreeActive || sharedState.bouquetOpen) return null;
    const res = pickDetailed(0, 0, true);
    if (!res) return null;
    interactWithScene(res.action, res.hit);
    return res.action;
  }

  function onPointerDown(event) {
    if (!root.visible) return;
    if (sharedState.shredTreeActive) {
      if (shredMsgOpen) return;
      if (event.target?.closest?.("button, input, textarea, .shred-tree-hud, .shred-msg-modal, .topbar, #mobile-hud")) return;
      if (event.button === 0) {
        const m = mapClientXY(event.clientX, event.clientY);
        shredDragStart = { x: m.x, y: m.y };
        shredDraggedFlip = false;
        shreddedTree.sweepPointer((m.x / m.w) * 2 - 1, -(m.y / m.h) * 2 + 1, camera);
      }
      return;
    }
    if (telescopeState.active) {
      if (event.button === 2) {
        setTelescopeActive(false);
        return;
      }
      if (event.button === 0 && !event.target?.closest?.("#mobile-hud, button, a")) {
        telescopeState.dragging = true;
        telescopeState.lastX = event.clientX;
        telescopeState.lastY = event.clientY;
      }
      return;
    }
    if (sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.bouquetOpen || event.button !== 0) return;
    const desktopLocked = isDesktopPointerLocked();
    if (!desktopLocked && event.target?.closest?.(CABIN_UI_BLOCK_SEL)) {
      downPos = null;
      return;
    }
    downPos = { x: event.clientX, y: event.clientY };
    const hitInfo = desktopLocked
      ? pickDetailed(0, 0, true)
      : pickDetailed(event.clientX, event.clientY, false);
    if (hitInfo && hitInfo.action === "window-frost") {
      isWipingFrost = true;
      window.__cabinWipingFrost = true;
      interactWithScene("window-frost", hitInfo.hit);
    }
  }

  function onPointerMove(event) {
    if (!root.visible) return;
    if (sharedState.shredTreeActive) {
      if (shredMsgOpen) return;
      const m = mapClientXY(event.clientX, event.clientY);
      const nx = (m.x / m.w) * 2 - 1;
      const ny = -(m.y / m.h) * 2 + 1;
      // 在树冠摇散阶段鼠标/手指滑过即物理扫掠树叶；明信片视图则实时驱动 ±7° 视差微倾并支持横向拖拽翻转
      const st = shreddedTree.getState();
      if (st.state === "POSTCARD_VIEW" && shredDragStart && !shredDraggedFlip) {
        if (Math.abs(m.x - shredDragStart.x) > 42) {
          shredDraggedFlip = true;
          shreddedTree.flipPostcard();
          syncShredHud();
        }
      }
      shreddedTree.sweepPointer(nx, ny, camera);
      return;
    }
    if (telescopeState.active) {
      if (telescopeState.dragging) {
        const dsx = event.clientX - telescopeState.lastX;
        const dsy = event.clientY - telescopeState.lastY;
        telescopeState.lastX = event.clientX;
        telescopeState.lastY = event.clientY;
        const isVL = isMobileIndoor && typeof window !== "undefined" && !!window.__virtualLandscape && window.innerHeight > window.innerWidth + 20;
        const dx = isVL ? dsy : dsx;
        const dy = isVL ? -dsx : dsy;
        const dragSign = isMobileIndoor ? 1 : (typeof window !== "undefined" && window.__dragLookSign === -1 ? -1 : 1);
        telescopeState.yawOffset = Math.max(-0.55, Math.min(0.55, telescopeState.yawOffset + dragSign * dx * 0.0014));
        telescopeState.pitchOffset = Math.max(-0.18, Math.min(0.32, telescopeState.pitchOffset - dragSign * dy * 0.0012));
      }
      return;
    }
    if (sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.bouquetOpen) {
      clearHoverHighlight();
      return;
    }
    const desktopLocked = isDesktopPointerLocked();
    if (isWipingFrost) {
      const hitInfo = desktopLocked
        ? pickDetailed(0, 0, true)
        : pickDetailed(event.clientX, event.clientY, false);
      if (hitInfo && hitInfo.action === "window-frost" && hitInfo.hit?.uv) {
        sharedState.frostWipes = invoke(outside, "wipeFrost", hitInfo.hit.uv.x, hitInfo.hit.uv.y) || sharedState.frostWipes;
        audio.unlock().then((r) => r && audio.playWipe());
      }
      return;
    }
    if (isMobileTouchIndoor()) return;
    // 左键拖拽转视角期间跳过 hover 3D 射线检测，并对普通移动做 65ms 节流，消除木屋室内鼠标顿挫
    if (!desktopLocked && (event.buttons & 1) !== 0) return;
    const nowHoverMs = performance.now();
    if (nowHoverMs - onPointerMove._lastHoverPickAt < 65) return;
    onPointerMove._lastHoverPickAt = nowHoverMs;
    const res = desktopLocked
      ? pickDetailed(0, 0, true)
      : (pickDetailed(event.clientX, event.clientY, false) || pickDetailed(0, 0, true));
    if (res) applyHoverHighlight(res.object, res.action);
    else clearHoverHighlight();
  }
  onPointerMove._lastHoverPickAt = 0;

  function onPointerUp(event) {
    if (sharedState.shredTreeActive) {
      if (shredMsgOpen) {
        shredDragStart = null;
        return;
      }
      const st = shreddedTree.getState();
      if (st.state === "POSTCARD_VIEW" && shredDragStart && !shredDraggedFlip) {
        const mUp = mapClientXY(event.clientX, event.clientY);
        const moved = Math.hypot(mUp.x - shredDragStart.x, mUp.y - shredDragStart.y);
        if (moved < 18 && !event.target?.closest?.("button, input, textarea, .shred-tree-hud, .shred-msg-modal, .topbar, #mobile-hud")) {
          shreddedTree.flipPostcard();
          syncShredHud();
        }
      }
      shredDragStart = null;
      shredDraggedFlip = false;
      return;
    }
    if (telescopeState.active) {
      telescopeState.dragging = false;
      return;
    }
    if (isWipingFrost) {
      isWipingFrost = false;
      window.__cabinWipingFrost = false;
      invoke(outside, "endWipeStroke");
      downPos = null;
      return;
    }
    if (!root.visible || sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.bouquetOpen || event.button !== 0) return;
    const desktopLocked = isDesktopPointerLocked();
    if (!desktopLocked) {
      if (!downPos || event.target?.closest?.(CABIN_UI_BLOCK_SEL)) {
        downPos = null;
        return;
      }
      if (Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y) > 14) {
        downPos = null;
        return;
      }
    }
    downPos = null;
    const res = desktopLocked
      ? pickDetailed(0, 0, true)
      : (pickDetailed(event.clientX, event.clientY, false) || pickDetailed(0, 0, true));
    if (res) interactWithScene(res.action, res.hit);
  }

  function onContextMenu(event) {
    if (telescopeState.active) {
      event.preventDefault();
      setTelescopeActive(false);
    }
  }

  function onTelescopeWheel(event) {
    if (!root.visible || !telescopeState.active) return;
    event.preventDefault();
    event.stopPropagation();
    const factor = event.deltaY < 0 ? 1.16 : (1 / 1.16);
    setTelescopeZoom(telescopeState.zoom * factor);
  }

  function onKeyDown(event) {
    const anyOverlayOpen = !!(telescopeState.active || shredMsgOpen || sharedState.shredTreeActive || sharedState.snowglobeOpen || sharedState.diaryOpen || sharedState.bouquetOpen);
    if (!root.visible && !anyOverlayOpen) return;
    if (telescopeState.active) {
      if (event.code === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setTelescopeActive(false);
        return;
      }
      // 望远镜无级变焦快捷键：+ / = / W / ArrowUp 放大；- / S / ArrowDown 缩小
      if (event.code === "Equal" || event.code === "NumpadAdd" || event.code === "KeyW" || event.code === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        setTelescopeZoom(telescopeState.zoom * 1.14);
        return;
      }
      if (event.code === "Minus" || event.code === "NumpadSubtract" || event.code === "KeyS" || event.code === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        setTelescopeZoom(telescopeState.zoom / 1.14);
        return;
      }
      return;
    }
    if (event.repeat) return;
    if (event.code === "Escape") {
      if (shredMsgOpen) {
        event.preventDefault();
        event.stopPropagation();
        setShredMsgModalOpen(false);
        return;
      }
      if (sharedState.shredTreeActive) {
        event.preventDefault();
        event.stopPropagation();
        setShredTreeInspect(false);
        return;
      }
      if (sharedState.bouquetOpen) {
        event.preventDefault();
        event.stopPropagation();
        setBouquetOpen(false);
        return;
      }
      if (sharedState.snowglobeOpen) {
        event.preventDefault();
        event.stopPropagation();
        setSnowglobeOpen(false);
        return;
      }
      if (ledgerBookOpen) {
        event.preventDefault();
        setLedgerOpen(false);
        return;
      }
      if (sharedState.diaryOpen) {
        event.preventDefault();
        // 分层 Esc 关闭：若纸艺立体书当前已掀开木屋内景，优先合上木屋而非直接关闭整本立体书
        try {
          const pcCabin = papercraftIframeEl?.contentWindow?.__papercraftCabin;
          if (pcCabin && pcCabin.getState && pcCabin.getState().state !== "EXTERIOR_ROAM") {
            pcCabin.exit();
            return;
          }
        } catch (_) {}
        setDiaryOpen(false);
        return;
      }
    }
    if (shredMsgOpen || window.__isTypingTarget?.(event)) return;
    if (!event.shiftKey) return;
    const action = KEYMAP[event.code];
    if (!action) return;
    event.preventDefault();
    handleAction(action);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("wheel", onTelescopeWheel, { passive: false, capture: true });
    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("keydown", onKeyDown, true);
  }

  function setVisible(value) {
    const inside = !!value;
    root.visible = inside;
    lighting.group.visible = inside;
    // 室内外空间声场低通滤波切换（进屋 420Hz 闷响 + 开启摆钟滴答，出门 18000Hz 恢复开阔）
    audio.setIndoorAcoustic(inside);
    if (!inside) {
      clearHoverHighlight();
      setTelescopeActive(false);
      setShredTreeInspect(false);
      setShredMsgModalOpen(false);
      setSnowglobeOpen(false);
      setDiaryOpen(false);
      if (warmVigTimer) {
        window.clearTimeout(warmVigTimer);
        warmVigTimer = null;
      }
      if (warmVigEl) warmVigEl.classList.remove("is-visible");
      isWipingFrost = false;
      window.__cabinWipingFrost = false;
      if (state.musicBox) stopGramophone(true);
      syncVinylHud();
      if (state.fireSound) {
        state.fireSound = false;
        lighting.setFireSound(false);
        audio.setFire(false);
      }
    } else {
      audio.resume();
      // 进木屋默认开启温和壁炉噼啪声，营造沉浸炉火氛围
      if (!state.fireSound) {
        state.fireSound = true;
        lighting.setFireSound(true);
        audio.setFire(true);
      }
    }
  }

  function updateOutdoorAudio(dt, windInfo) {
    if (windInfo) {
      audio.updateOutdoorWind((windInfo.wind || 0.35) + (windInfo.gust || 0));
    }
  }

  function setPixelRatio(pr) {
    invoke(outside, "setPixelRatio", pr);
    invoke(table, "setPixelRatio", pr);
  }

  let hoverAcc = 0;
  function update(dt, elapsed, windInfo) {
    if (!root.visible) return;
    if (isCenterAimMode() && !isWipingFrost) {
      hoverAcc += dt;
      if (hoverAcc >= 0.08) {
        hoverAcc = 0;
        refreshCenterHover();
      }
    }
    if (warmGlowLeft > 0) {
      warmGlowLeft = Math.max(0, warmGlowLeft - dt);
      if (warmGlowLeft === 0) state.warmGlow = false;
    }
    // 壁炉火候随时间缓慢自然回落（55 秒降 1 档，最低保留 1 档微火余烬）
    if (sharedState.fireLevel > 1) {
      fireDecayTimer += dt;
      if (fireDecayTimer > 55) {
        fireDecayTimer = 0;
        setFireLevel(sharedState.fireLevel - 1, true);
      }
    }
    const warm = state.warmGlow ? 0.55 + 0.45 * Math.sin(elapsed * 3.0) : 0;
    lighting.setWarmBoost(warm);
    if (windInfo && typeof windInfo.daylight === "number") {
      lighting.setDaylight(windInfo.daylight);
      outside.setDaylight(windInfo.daylight);
    }
    if (windInfo && windInfo.phaseFrom && windInfo.phaseTo) {
      lighting.setPhaseBlend?.(windInfo.phaseFrom, windInfo.phaseTo, windInfo.phaseBlend ?? 1.0);
    } else if (windInfo && windInfo.phaseKey) {
      lighting.setPhaseBlend?.(windInfo.phaseKey, windInfo.phaseKey, 1.0);
    }
    if (windInfo && typeof windInfo.dayHours === "number") {
      invoke(fireplace, "setTimeOfDay", windInfo.dayHours / 24);
    } else if (windInfo && typeof windInfo.clockT === "number") {
      invoke(fireplace, "setTimeOfDay", windInfo.clockT);
    }
    invoke(fireplace, "update", dt, elapsed);
    invoke(tree, "update", dt, elapsed);
    invoke(table, "update", dt, elapsed, camera);
    invoke(room, "update", dt, elapsed);
    invoke(outside, "update", dt, elapsed, windInfo);
    const fmNow = invoke(outside, "getFrostMetrics");
    if (fmNow && typeof fmNow.meltProgress === "number") {
      invoke(lighting, "setWindowMeltBoost", fmNow.meltProgress);
    }
    invoke(lighting, "update", dt, elapsed);
    audio.update(dt);
  }

  return {
    root,
    scale,
    state,
    sharedState,
    batchStats,
    lightmapUvStats,
    lightmapRuntime,
    hasEnvMap: !!envMap,
    exportBakeProxy: () => buildCabinBakeProxyGLB(root, { fire: fireplace.fireAnchor, chandelier: room.anchors.chandelier }),
    setLightmapEnabled: (on) => lightmapRuntime.setEnabled(on),
    getLightmapTelemetry: () => lightmapRuntime.getTelemetry(),
    getFloorMesh: () => root.getObjectByName("cabin-wood-floor"),
    getFrostMetrics: () => invoke(outside, "getFrostMetrics"),
    getCurtainProgress: () => invoke(outside, "getCurtainProgress") ?? 1.0,
    wipeFrostAt: (u, v) => invoke(outside, "wipeFrost", u, v),
    setDustScale: (s) => invoke(lighting, "setDustScale", s),
    setQualityTier: (tier) => {
      invoke(lighting, "setQualityTier", tier);
      if (materials?.woodFloor) {
        materials.woodFloor.envMapIntensity = tier === "cinematic" ? 0.96 : 0.82;
      }
    },
    getSharedState: () => sharedState,
    getInspectState: () => ({
      sharedState: { ...sharedState, lights: { ...sharedState.lights } },
      frost: invoke(outside, "getFrostMetrics"),
      cocoa: invoke(table, "getCocoaState"),
      playground: invoke(table, "getPlaygroundState"),
      fireplaceExtra: invoke(fireplace, "getExtraState"),
      treeMode: invoke(tree, "getLightMode"),
      snowGlobe: invoke(fireplace, "getSnowGlobeState"),
      acoustic: audio.getAcousticState(),
    }),
    triggerStockings: () => {
      invoke(fireplace, "triggerStockings");
      audio.unlock().then((r) => r && audio.playStockingBurst());
    },
    petCat: () => {
      invoke(fireplace, "petCat");
      audio.unlock().then((r) => r && audio.playCatPurr());
    },
    toggleJackInBox: (immediate = false) => invoke(table, "toggleJackInBox", immediate),
    toggleCarousel: () => invoke(table, "toggleCarousel"),
    cycleTreeLights: () => invoke(tree, "cycleLightMode"),
    selectGramophoneTrack,
    stopGramophone,
    getGramophoneState: () => ({
      playing: !!(state.musicBox && sharedState.gramophoneTrack >= 0),
      trackIndex: sharedState.gramophoneTrack,
      track: sharedState.gramophoneTrack >= 0 ? audio.getTrackMetadata()[sharedState.gramophoneTrack] : null,
      tracks: audio.getTrackMetadata(),
      crate: invoke(room, "getVinylCrateState"),
    }),
    getTelescopeState: () => telescopeState,
    hasActiveOverlay: () => !!(sharedState.diaryOpen || sharedState.snowglobeOpen || sharedState.shredTreeActive || shredMsgOpen || telescopeState.active || sharedState.bouquetOpen || vinylShelf?.isOpen?.() || paperNote?.isOpen?.()),
    openVinylShelf: () => vinylShelf?.open?.(),
    closeVinylShelf: () => vinylShelf?.close?.(),
    openPaperNote: (opts) => paperNote?.open?.(opts),
    closePaperNote: () => paperNote?.close?.(),
    setSnowglobeOpen,
    setBouquetOpen,
    getBouquetPropAudit,
    getBouquetVaseCameraPose,
    setTelescopeActive,
    setTelescopeZoom,
    shreddedTree,
    setShredTreeInspect,
    setShredMsgModalOpen,
    getShredTreeMacroCamera: () => shreddedTree.getMacroCameraPose(),
    setFireLevel,
    setCurtainsOpen,
    setLightZone,
    setDiaryOpen,
    setLedgerOpen,
    handleAction,
    interactWithScene,
    interactCenter,
    refreshCenterHover,
    pick,
    setVisible,
    setPixelRatio,
    pinWallPolaroid: (dataUrl) => invoke(fireplace, "pinPolaroidPhoto", dataUrl),
    triggerMidnightChime: () => {
      invoke(fireplace, "chimeClock");
      audio.unlock().then((r) => r && audio.playClockChime());
    },
    getCozyExtrasState: () => invoke(fireplace, "getExtraState") || {},
    updateOutdoorAudio,
    update,
    audio,
  };
}
