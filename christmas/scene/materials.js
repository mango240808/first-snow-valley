import * as THREE from "../../vendor/three.module.min.js";

// 使用 PMREMGenerator 在内存中动态构建 1:1 真实北欧木屋六面暖木盒室 IBL（壁炉炽橙火口 + 六格冷月极光窗 + 顶部 6 盏吊灯环 + 深酒红波斯地毯）
export function createInteriorEnvMap(renderer) {
  if (!renderer) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x140e0a);

    const addRect = (color, pos, size, rot = [0, 0, 0]) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(m);
    };

    // 1) 六面真实木屋围合反射面（暖蜜棕原木墙 + 暗橡木人字坡顶 + 深红波斯地毯地板）
    addRect(new THREE.Color(0.32, 0.20, 0.12), [0, 1.5, -2.5], [6.0, 3.2], [0, 0, 0]);           // 后墙
    addRect(new THREE.Color(0.24, 0.15, 0.09), [0, 1.5,  2.5], [6.0, 3.2], [0, Math.PI, 0]);     // 前门墙
    addRect(new THREE.Color(0.26, 0.16, 0.10), [-3.0, 1.5, 0], [5.0, 3.2], [0, Math.PI / 2, 0]); // 左书架墙
    addRect(new THREE.Color(0.22, 0.16, 0.13), [ 3.0, 1.5, 0], [5.0, 3.2], [0, -Math.PI / 2, 0]);// 右冷月侧墙
    addRect(new THREE.Color(0.18, 0.11, 0.07), [0, 3.3, 0], [6.0, 5.0], [Math.PI / 2, 0, 0]);    // 人字木吊顶
    addRect(new THREE.Color(0.28, 0.14, 0.10), [0, -0.2, 0], [6.0, 5.0], [-Math.PI / 2, 0, 0]);  // 磨损木地板
    addRect(new THREE.Color(0.38, 0.10, 0.11), [0.05, -0.18, 0.2], [3.1, 2.3], [-Math.PI / 2, 0, 0]); // 波斯红地毯

    // 2) 高动态壁炉火焰双层发射窗（暖金炽核心 + 橘红余晖晕，在黄铜/玻璃/磨损地板上打出逼真火光倒影）
    addRect(new THREE.Color(7.5, 2.8, 0.55), [-0.35, 0.55, -2.42], [0.85, 0.72]);
    addRect(new THREE.Color(2.4, 0.92, 0.24), [-0.35, 0.85, -2.45], [1.65, 1.45]);

    // 3) 后墙右侧六格观景窗清冷极光+冷月冰蓝反射面（带真实十字窗棂暗条）
    addRect(new THREE.Color(0.95, 2.45, 3.45), [1.70, 1.58, -2.42], [1.56, 1.42]);
    addRect(new THREE.Color(0.35, 1.55, 1.45), [1.70, 2.02, -2.40], [1.46, 0.44]); // 窗上部翡翠极光带
    addRect(new THREE.Color(0.12, 0.08, 0.05), [1.70, 1.58, -2.38], [0.05, 1.44]); // 竖窗棂
    addRect(new THREE.Color(0.12, 0.08, 0.05), [1.70, 1.80, -2.38], [1.56, 0.04]); // 上横棂
    addRect(new THREE.Color(0.12, 0.08, 0.05), [1.70, 1.32, -2.38], [1.56, 0.04]); // 下横棂

    // 4) 右侧插花窗冷蓝天光反射面
    addRect(new THREE.Color(0.65, 1.45, 2.10), [2.92, 1.50, 0.35], [0.96, 1.18], [0, -Math.PI / 2, 0]);

    // 5) 顶部锻铁大吊灯 6 盏暖金烛光点环（在茶几瓷杯/铜壶/胡桃木面上呈现星点高光）
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 3.1, 1.25) }),
      );
      orb.position.set(0.05 + Math.cos(a) * 0.44, 2.58, Math.sin(a) * 0.44);
      envScene.add(orb);
    }

    const rt = pmrem.fromScene(envScene, 0.025);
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

  // Round 43: 全面接入离线 PolyHaven 扫描 PBR（原木墙、橡木家具、屋架大梁、壁炉粗凿花岗岩毛石）
  const scannedLog = pbrSuite?.wood_log ? pbrSuite.wood_log.cloneWithRepeat(2.4, 1.6) : null;
  const scannedDarkWood = (pbrSuite?.deck_planks || pbrSuite?.wood_floor)
    ? (pbrSuite.deck_planks || pbrSuite.wood_floor).cloneWithRepeat(2.0, 2.0)
    : null;
  const scannedBeam = pbrSuite?.wood_log ? pbrSuite.wood_log.cloneWithRepeat(3.2, 1.2) : null;
  const scannedRock = pbrSuite?.rock ? pbrSuite.rock.cloneWithRepeat(1.8, 2.2) : null;
  if (scannedLog) scannedLog.orm.channel = 0;
  if (scannedDarkWood) scannedDarkWood.orm.channel = 0;
  if (scannedBeam) scannedBeam.orm.channel = 0;
  if (scannedRock) scannedRock.orm.channel = 0;

  // Round 45+48: 手削蜜棕冷杉原木 + 粗颗粒米白石灰泥缝内墙（启用 vertexColors 承接 3D 圆木灰泥深沟 AO 与墙角/檐口建筑阴角压暗）
  const spruceWall = std({
    map: textures.wall.map,
    normalMap: textures.wall.normalMap,
    normalScale: new THREE.Vector2(1.22, 1.22),
    roughnessMap: textures.wall.ormMap || textures.wall.roughnessMap,
    aoMap: textures.wall.ormMap || null,
    aoMapIntensity: textures.wall.ormMap ? 0.68 : 0.0,
    color: 0xdccbb8,
    roughness: 1.0,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.34,
  });

  const darkOak = std({
    map: scannedDarkWood ? scannedDarkWood.albedo : textures.oak.map,
    normalMap: scannedDarkWood ? scannedDarkWood.normal_gl : textures.oak.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: scannedDarkWood ? scannedDarkWood.orm : textures.oak.roughnessMap,
    aoMap: scannedDarkWood ? scannedDarkWood.orm : null,
    aoMapIntensity: scannedDarkWood ? 0.58 : 0.0,
    color: scannedDarkWood ? 0x9b7252 : 0x5d3e29,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.48,
  });

  const timberBeam = std({
    map: scannedBeam ? scannedBeam.albedo : textures.oak.map,
    normalMap: scannedBeam ? scannedBeam.normal_gl : textures.oak.normalMap,
    normalScale: new THREE.Vector2(1.02, 1.02),
    roughnessMap: scannedBeam ? scannedBeam.orm : textures.oak.roughnessMap,
    aoMap: scannedBeam ? scannedBeam.orm : null,
    aoMapIntensity: scannedBeam ? 0.65 : 0.0,
    color: scannedBeam ? 0x6e4a32 : 0x422a1b,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });

  // 壁炉粗凿毛石：全面升级为离线扫描花岗岩毛石 PBR，呈现真石矿颗粒凹凸与哑光石肌理
  const stone = std({
    map: scannedRock ? scannedRock.albedo : textures.stone.map,
    normalMap: scannedRock ? scannedRock.normal_gl : textures.stone.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: scannedRock ? scannedRock.orm : textures.stone.roughnessMap,
    aoMap: scannedRock ? scannedRock.orm : null,
    aoMapIntensity: scannedRock ? 0.68 : 0.0,
    color: scannedRock ? 0xb5aba0 : 0xd0c7bc,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.24,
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

  // Round 45+48: 复古祖母墨绿手刷企口护墙板（加 vertexColors 支持底缝/墙角/腰线阴角压暗）
  const wainscotGreen = new THREE.MeshPhysicalMaterial({
    map: textures.wainscot ? textures.wainscot.map : null,
    normalMap: textures.wainscot ? textures.wainscot.normalMap : (scannedDarkWood ? scannedDarkWood.normal_gl : textures.wall.normalMap),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.wainscot ? textures.wainscot.ormMap : (scannedDarkWood ? scannedDarkWood.orm : textures.wall.roughnessMap),
    aoMap: textures.wainscot ? textures.wainscot.ormMap : null,
    aoMapIntensity: textures.wainscot ? 0.65 : 0.0,
    color: textures.wainscot ? 0xcad9d0 : 0x1a422f,
    roughness: textures.wainscot ? 1.0 : 0.78,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.54,
    vertexColors: true,
    envMap,
    envMapIntensity: 0.28,
  });

  // Round 45: 16 本北欧古典精装藏书单批次 InstancedMesh 材质（分面精准映射：+Z 书脊、±Y/-Z 泛黄书页切口、±X 同色皮革封面）
  const bookAtlasMat = std({
    map: textures.bookAtlas ? textures.bookAtlas.map : null,
    normalMap: textures.bookAtlas ? textures.bookAtlas.normalMap : null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.bookAtlas ? textures.bookAtlas.roughnessMap : null,
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.12,
    envMapIntensity: 0.54,
  });
  bookAtlasMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aBookSlot;
        varying float vBookCoverEdge;
        `,
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        {
          float slot = floor(clamp(aBookSlot, 0.0, 15.0) + 0.5);
          vec2 bUv = uv;
          vBookCoverEdge = 0.0;
          if (normal.z > 0.5) {
            // +Z 书脊正面：严格映射至 16 槽对应高清复古精装书脊（v in [0.175, 0.992]）
            bUv = vec2((slot + 0.03 + uv.x * 0.94) / 16.0, mix(0.175, 0.992, uv.y));
          } else if (abs(normal.y) > 0.5 || normal.z < -0.5) {
            // 顶部/底部/背面切口：采样下方泛黄层叠手工书页切口带（纸纹沿书厚度方向排布）
            bUv = vec2(fract(uv.y * 0.42 + slot * 0.137), mix(0.016, 0.152, uv.x));
          } else {
            // 左右硬壳封面/封底：取同槽素皮/素布纹理带，绝不把书脊文字印到书壳大面
            bUv = vec2((slot + mix(0.05, 0.17, uv.x)) / 16.0, mix(0.24, 0.54, uv.y));
            vec2 edgeDist = min(uv, 1.0 - uv);
            vBookCoverEdge = 1.0 - smoothstep(0.02, 0.11, min(edgeDist.x, edgeDist.y));
          }
          #ifdef USE_MAP
            vMapUv = bUv;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv = bUv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = bUv;
          #endif
        }
        `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vBookCoverEdge;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.rgb *= (1.0 - vBookCoverEdge * 0.16);
        `,
      );
  };
  bookAtlasMat.customProgramCacheKey = () => "cabin-book-atlas-v1";

  // Round 45: 19 世纪复古铜版水彩《初雪山谷》地形测绘图材质（含微弱棉纸纤维法线与哑光纸面）
  const valleyMap = new THREE.MeshPhysicalMaterial({
    map: textures.valleyMap || null,
    normalMap: textures.linen.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.84,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
    envMap,
    envMapIntensity: 0.24,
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
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: textures.linen.roughnessMap,
    color: 0x62131b, // 醇厚勃艮第酒红重磅天鹅绒（彻底消除冷光泛粉红塑料感）
    sheen: 0.86,
    sheenRoughness: 0.58,
    sheenColor: 0x9c2832,
    side: THREE.DoubleSide,
    envMapIntensity: 0.18,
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
    map: textures.ceramicWarmPbr?.map || null,
    normalMap: textures.ceramicWarmPbr?.normalMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.ceramicWarmPbr?.roughnessMap || null,
    color: 0xe6ddd0,
    roughness: textures.ceramicWarmPbr ? 1.0 : 0.36,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
    envMap,
    envMapIntensity: 0.58,
  });

  const ceramicTerracotta = new THREE.MeshPhysicalMaterial({
    map: textures.ceramicTerracottaPbr?.map || null,
    normalMap: textures.ceramicTerracottaPbr?.normalMap || null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.ceramicTerracottaPbr?.roughnessMap || null,
    color: 0xe8d8ce,
    roughness: textures.ceramicTerracottaPbr ? 1.0 : 0.68,
    metalness: 0.0,
    clearcoat: 0.10,
    clearcoatRoughness: 0.55,
    envMap,
    envMapIntensity: 0.32,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    map: textures.linen.map,
    normalMap: textures.linen.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: 0xf6e2be,
    emissive: 0xffa048,
    emissiveIntensity: 0.42, // 温润暖珀亚麻灯罩质感，彻底去光滑塑料感
    roughness: 0.66,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
    envMap,
    envMapIntensity: 0.36,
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
    normalMap: textures.needleNormalMap || null,
    normalScale: new THREE.Vector2(0.88, 0.88),
    alphaTest: 0.35,
    color: 0x458e62, // 深邃青翠北欧冷杉墨绿，在 2200K 壁炉暖橙火光下立体不发枯黄
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMap,
    envMapIntensity: 0.14,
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
    bookAtlasMat,
    valleyMap,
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
    wax: new THREE.MeshPhysicalMaterial({
      color: 0xf4e3be,
      emissive: 0x6b3a12,
      emissiveIntensity: 0.24, // 蜡烛顶部温润暖透光 SSS 质感
      roughness: 0.52,
      metalness: 0.0,
      sheen: 0.42,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xffe4b4),
      envMap,
      envMapIntensity: 0.38,
    }),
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
      opacity: 0.84,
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
    painting: new THREE.MeshPhysicalMaterial({
      map: textures.painting,
      normalMap: textures.linen.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.58,
      metalness: 0.0,
      clearcoat: 0.20,
      clearcoatRoughness: 0.44, // 古董博物馆油画薄清漆光泽 + 亚麻画布细纹
      envMap,
      envMapIntensity: 0.38,
    }),
    // 克制的自发光材质（略高于 Bloom 阈值 1.05 产生柔和辉光，不过曝发白）
    filamentGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.45, 0.52), toneMapped: false }),
    fairyBulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.55, 0.55), toneMapped: false }),
    candleFlame: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.65, 0.38), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }),
    windowFrost: new THREE.MeshBasicMaterial({ color: 0xa8d4e6, transparent: true, opacity: 0.12, depthWrite: false }),
  };
}
