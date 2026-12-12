import * as THREE from "../../vendor/three.module.min.js";

// 使用 PMREMGenerator 在内存中动态生成暖色调北欧室内 IBL 环境贴图（零外部资源）
export function createInteriorEnvMap(renderer) {
  if (!renderer) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x16110e);

    // 模拟壁炉暖橙光源 + 顶部吊灯暖金 + 窗外极光冰蓝冷光球，让金属/玻璃/陶瓷/木面拥有真实冷暖反射
    const addLightPanel = (color, pos, scale) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 8),
        new THREE.MeshBasicMaterial({ color }),
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      envScene.add(m);
    };
    addLightPanel(new THREE.Color(5.5, 2.3, 0.7), [-1.2, 0.9, -4.2], [1.6, 1.4, 0.6]); // 壁炉暖火
    addLightPanel(new THREE.Color(3.4, 2.2, 1.1), [0.0, 4.2, 0.2], [1.8, 0.6, 1.8]);   // 顶部吊灯
    addLightPanel(new THREE.Color(0.8, 2.1, 3.0), [3.8, 1.8, -3.5], [1.8, 2.0, 0.6]);  // 窗口冰蓝雪夜
    addLightPanel(new THREE.Color(0.5, 1.1, 1.5), [4.5, 1.6, 1.0], [0.6, 1.6, 1.6]);   // 侧窗冷光
    addLightPanel(new THREE.Color(0.35, 0.22, 0.14), [0.0, -3.5, 0.0], [5.0, 0.5, 5.0]); // 暖木地板漫反射

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

export function createMaterials(textures, envMap = null, pbrSuite = null) {
  const std = (opts) => {
    const m = new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: opts.envMapIntensity ?? 0.55,
      ...opts,
    });
    return m;
  };

  // 软装布艺物理绒感工厂（MeshPhysicalMaterial + sheen + 高频织物法线，彻底消除塑料感）
  const physFabric = (opts) => new THREE.MeshPhysicalMaterial({
    envMap,
    envMapIntensity: opts.envMapIntensity ?? 0.24,
    metalness: 0.0,
    roughness: 1.0,
    sheen: opts.sheen ?? 0.82,
    sheenRoughness: opts.sheenRoughness ?? 0.68,
    sheenColor: new THREE.Color(opts.sheenColor ?? 0xf3e4d0),
    ...opts,
  });

  // 宽幅实木磨损地板：优先接入标准离线扫描 wood_floor PBR（albedo + normal_gl + orm），
  // 并通过 onBeforeCompile 按门口→茶几→壁炉常走动线调制磨损粗糙度（0.34~0.46 暖油光 vs 墙角 0.78~0.90 哑光）
  const scannedFloor = pbrSuite?.wood_floor ? pbrSuite.wood_floor.cloneWithRepeat(2.8, 2.2) : null;
  if (scannedFloor) scannedFloor.orm.channel = 0;
  const woodFloor = std({
    map: scannedFloor ? scannedFloor.albedo : textures.oak.map,
    normalMap: scannedFloor ? scannedFloor.normal_gl : textures.oak.normalMap,
    normalScale: new THREE.Vector2(0.86, 0.86),
    roughnessMap: scannedFloor ? scannedFloor.orm : textures.oak.roughnessMap,
    aoMap: scannedFloor ? scannedFloor.orm : null,
    aoMapIntensity: scannedFloor ? 0.72 : 0.0,
    color: scannedFloor ? 0xcca886 : 0xa68366,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.82,
  });
  woodFloor.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFloorLocalPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFloorLocalPos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFloorLocalPos;")
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        vec2 fp = vFloorLocalPos.xz;
        float dEntry = length((fp - vec2(0.0, 1.55)) * vec2(1.15, 0.82));
        float dHearth = length((fp - vec2(-0.35, -1.05)) * vec2(0.85, 1.05));
        float dWalk = length((fp - vec2(-0.15, 0.25)) * vec2(0.68, 0.58));
        float wear = clamp(max(max(1.0 - smoothstep(0.35, 1.35, dEntry), 1.0 - smoothstep(0.45, 1.55, dHearth)), 1.0 - smoothstep(0.50, 1.85, dWalk)), 0.0, 1.0);
        // 保留木板暗缝的高粗糙度，仅在木板面呈现自然踩磨暖油光
        float grooveKeep = smoothstep(0.78, 0.90, roughnessFactor);
        float wornRough = mix(0.82, 0.41, wear);
        roughnessFactor = mix(clamp(roughnessFactor * 0.45 + wornRough * 0.62, 0.38, 0.88), 0.92, grooveKeep);
        `,
      );
  };
  woodFloor.customProgramCacheKey = () => "cabin-oak-floor-wear-v1";

  const spruceWall = std({
    map: textures.wall.map,
    normalMap: textures.wall.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.wall.roughnessMap,
    color: 0xdccab6,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  const darkOak = std({
    map: textures.oak.map,
    normalMap: textures.oak.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.oak.roughnessMap,
    color: 0x5d3e29,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  const timberBeam = std({
    map: textures.oak.map,
    normalMap: textures.oak.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.oak.roughnessMap,
    color: 0x422a1b,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.28,
  });

  const stone = std({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.stone.roughnessMap,
    color: 0xd0c7bc,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const rug = physFabric({
    map: textures.rug.map,
    normalMap: textures.rug.normalMap,
    normalScale: new THREE.Vector2(1.10, 1.10),
    roughnessMap: textures.rug.roughnessMap,
    color: 0xffffff,
    sheen: 0.34,
    sheenRoughness: 0.78,
    sheenColor: 0x8c2e34, // 压低米黄掠射光泛白，完整呈现浓郁酒红/靛蓝/暖金复古波斯织锦
    envMapIntensity: 0.16,
  });

  const wainscotGreen = std({
    normalMap: textures.wall.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.wall.roughnessMap,
    color: 0x22543c, // 纯正浓郁复古祖母墨绿护墙板（不叠乘深棕原木色图，清晰优雅）
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.30,
  });

  const linenCream = physFabric({
    map: textures.linen.map,
    normalMap: textures.linen.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: textures.linen.roughnessMap,
    color: 0xd8cec0,
    sheen: 0.78,
    sheenRoughness: 0.68,
    sheenColor: 0xf4eadb,
    envMapIntensity: 0.24,
  });

  const curtainFabric = physFabric({
    map: textures.linen.map,
    normalMap: textures.linen.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.linen.roughnessMap,
    color: 0x821822, // 浓郁复古深红丝绒长窗帘，搭配窗外清冷极光蓝形成顶级电影冷暖对比
    sheen: 0.96,
    sheenRoughness: 0.52,
    sheenColor: 0xe66a74,
    side: THREE.DoubleSide,
    envMapIntensity: 0.16,
  });

  const sofaFabric = physFabric({
    map: textures.linen.map,
    normalMap: textures.linen.normalMap,
    normalScale: new THREE.Vector2(0.84, 0.84),
    roughnessMap: textures.linen.roughnessMap,
    color: 0x566155, // 北欧灰松绿粗纺羊毛绒感
    sheen: 0.90,
    sheenRoughness: 0.62,
    sheenColor: 0xaab8a6,
    envMapIntensity: 0.26,
  });

  const plaid = physFabric({
    map: textures.plaid.map,
    normalMap: textures.plaid.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: textures.plaid.roughnessMap,
    color: 0xffffff,
    sheen: 0.92,
    sheenRoughness: 0.60,
    sheenColor: 0xf0c9b0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.26,
  });

  const leather = std({
    map: textures.leather.map,
    normalMap: textures.leather.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.leather.roughnessMap,
    color: 0x8c5334,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });

  const wroughtIron = std({
    color: 0x222224,
    metalness: 0.85,
    roughness: 0.44,
    envMapIntensity: 0.85,
  });

  const brass = std({
    color: 0xb8863c,
    metalness: 0.9,
    roughness: 0.30,
    envMapIntensity: 1.05,
  });

  const gold = std({
    color: 0xd19f47,
    metalness: 0.92,
    roughness: 0.25,
    envMapIntensity: 1.1,
  });

  const ceramicWarm = new THREE.MeshPhysicalMaterial({
    color: 0xe7dfd1,
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMap,
    envMapIntensity: 0.85,
  });

  const ceramicTerracotta = new THREE.MeshPhysicalMaterial({
    color: 0x9b543b,
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
    envMap,
    envMapIntensity: 0.5,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xfff0d4,
    emissive: 0xffa852,
    emissiveIntensity: 0.46, // 适度克制防止壁灯与吊灯灯罩死白过曝
    roughness: 0.48,
    metalness: 0.0,
    transparent: true,
    opacity: 0.76,
    envMap,
    envMapIntensity: 0.55,
  });

  const clearGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd4e6ee,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
    envMap,
    envMapIntensity: 1.0,
  });

  const needleMat = new THREE.MeshStandardMaterial({
    map: textures.needleMap,
    alphaTest: 0.35,
    color: 0x8fb598, // 沉稳北欧松针深绿，避免受暗梁附近灯光照射产生亮绿荧光感
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMap,
    envMapIntensity: 0.18,
  });

  const paper = std({
    map: textures.paper.map,
    normalMap: textures.paper.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.paper.roughnessMap,
    color: 0xbda886, // 适度压低反照率，确保室内吊灯+壁炉双暖光下书页插画与文字清晰不死白
    roughness: 1.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.08,
  });

  return {
    woodFloor,
    spruceWall,
    darkOak,
    timberBeam,
    stone,
    rug,
    wainscotGreen,
    linenCream,
    curtainFabric,
    sofaFabric,
    plaid,
    leather,
    wroughtIron,
    brass,
    gold,
    ceramicWarm,
    ceramicTerracotta,
    frostedGlass,
    clearGlass,
    needleMat,
    paper,
    // 辅助哑光织物与节日饰品材质（全部启用物理绒感 sheen，告别塑料反光）
    crimsonFabric: physFabric({
      color: 0x841e26, normalMap: textures.linen.normalMap, normalScale: new THREE.Vector2(0.68, 0.68),
      roughnessMap: textures.linen.roughnessMap, sheen: 0.88, sheenRoughness: 0.62, sheenColor: 0xe4989a,
    }),
    forestFabric: physFabric({
      color: 0x1d4833, normalMap: textures.linen.normalMap, normalScale: new THREE.Vector2(0.68, 0.68),
      roughnessMap: textures.linen.roughnessMap, sheen: 0.85, sheenRoughness: 0.64, sheenColor: 0x8ec2a4,
    }),
    creamWool: physFabric({
      color: 0xede3d2, normalMap: textures.linen.normalMap, normalScale: new THREE.Vector2(0.76, 0.76),
      roughnessMap: textures.linen.roughnessMap, sheen: 0.92, sheenRoughness: 0.72, sheenColor: 0xfff8eb,
    }),
    suedeSlipper: physFabric({
      color: 0x7d4c2d, normalMap: textures.leather.normalMap, normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.linen.roughnessMap, sheen: 0.94, sheenRoughness: 0.70, sheenColor: 0xd8a882,
    }),
    castIron: std({ color: 0x1a1a1d, metalness: 0.78, roughness: 0.56, envMapIntensity: 0.72 }),
    wax: std({ color: 0xf4e4c1, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.35 }),
    cocoa: new THREE.MeshPhysicalMaterial({
      color: 0x3b1f12, roughness: 0.14, metalness: 0.0, clearcoat: 0.85, clearcoatRoughness: 0.12, envMap, envMapIntensity: 0.95,
    }),
    cookie: std({ color: 0x9b5f2c, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.16 }),
    icing: std({ color: 0xf6efe2, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.25 }),
    pineCone: std({ color: 0x4b2e1b, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.22 }),
    charredWood: std({ color: 0x1a130f, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.15 }),
    pineBark: std({ color: 0x3a2518, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.2 }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    ornamentRed: new THREE.MeshPhysicalMaterial({
      color: 0x991b24, roughness: 0.16, metalness: 0.55, clearcoat: 0.9, clearcoatRoughness: 0.1, envMap, envMapIntensity: 1.2,
    }),
    ornamentGold: new THREE.MeshPhysicalMaterial({
      color: 0xd49f42, roughness: 0.18, metalness: 0.85, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap, envMapIntensity: 1.3,
    }),
    ornamentSilver: new THREE.MeshPhysicalMaterial({
      color: 0xcfd6dc, roughness: 0.15, metalness: 0.88, clearcoat: 0.85, clearcoatRoughness: 0.1, envMap, envMapIntensity: 1.3,
    }),
    painting: std({ map: textures.painting, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.3 }),
    // 克制的自发光材质（略高于 Bloom 阈值 1.05 产生柔和辉光，不过曝发白）
    filamentGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.45, 0.52), toneMapped: false }),
    fairyBulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.55, 0.55), toneMapped: false }),
    candleFlame: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.65, 0.38), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }),
    windowFrost: new THREE.MeshBasicMaterial({ color: 0xa8d4e6, transparent: true, opacity: 0.12, depthWrite: false }),
  };
}
