import * as THREE from 'three';

/**
 * 《圣诞书 / 初雪山谷》Round 17B — 动作 2 专属云层凹痕与防穿模软云幕
 * - 在圣诞树顶星上方入画走廊生成两层 24x24 加密软云片
 * - 实时接收莉娜食指/拇指世界坐标，在顶点着色器计算高斯向下凹痕，同时在指尖穿入核心处做柔和羽化
 * - 杜绝“手穿模云层硬切边”，移动端几乎零额外开销
 */

const CLOUD_DENT_VERT = /* glsl */ `
  uniform vec3  uFingerWorld;   // 指尖世界坐标
  uniform float uDentDepth;     // 凹痕最大下压深度 (m)
  uniform float uDentRadius;    // 凹痕高斯半径 (m)
  uniform float uDentActive;    // 0..1 凹痕激活权重
  uniform float uTime;

  varying vec2  vUv;
  varying float vDentAmount;
  varying float vRadial;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);

    // 轻微云絮浮动
    float drift = sin(worldPos.x * 0.35 + uTime * 0.45) * cos(worldPos.z * 0.32 - uTime * 0.38) * 0.14;
    worldPos.y += drift;

    // 根据指尖世界坐标 (XZ 平面距离 + 垂直接近度) 产生局部高斯向下凹痕
    vec2 dXZ = worldPos.xz - uFingerWorld.xz;
    float r2 = dot(dXZ, dXZ);
    float sig2 = max(0.25, uDentRadius * uDentRadius);
    float gauss = exp(-r2 / (2.0 * sig2));
    float yProx = smoothstep(5.5, 0.0, abs(worldPos.y - uFingerWorld.y));
    float dent = gauss * yProx * uDentActive;

    worldPos.y -= dent * uDentDepth;
    // 凹痕四周微微向内收拢，形成真实云被指尖压凹的立体卷边
    vec2 inward = r2 > 0.001 ? (-normalize(dXZ) * dent * 0.24) : vec2(0.0);
    worldPos.xz += inward;

    vDentAmount = dent;
    vRadial = length((uv - 0.5) * 2.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CLOUD_DENT_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform float uWarmLamp;
  uniform float uTime;

  varying vec2  vUv;
  varying float vDentAmount;
  varying float vRadial;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      vec2 i0 = floor(p);
      vec2 f0 = fract(p);
      f0 = f0 * f0 * (3.0 - 2.0 * f0);
      float n = mix(
        mix(hash21(i0), hash21(i0 + vec2(1.0, 0.0)), f0.x),
        mix(hash21(i0 + vec2(0.0, 1.0)), hash21(i0 + vec2(1.0, 1.0)), f0.x),
        f0.y
      );
      v += a * n;
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uOpacity <= 0.005) discard;
    float edgeMask = smoothstep(1.0, 0.28, vRadial);
    if (edgeMask <= 0.005) discard;

    float n = fbm(vUv * 5.2 + vec2(uTime * 0.04, -uTime * 0.025));
    float cloudShape = smoothstep(0.24, 0.78, n) * edgeMask;

    // 凹痕窝内带柔和冷暗影 + 边缘受书外台灯微暖照亮，指尖正下方留出柔和透口防止硬穿模
    vec3 baseCol = mix(vec3(0.28, 0.36, 0.52), vec3(0.64, 0.72, 0.84), n);
    vec3 dentShadow = vec3(0.14, 0.19, 0.30);
    vec3 col = mix(baseCol, dentShadow, clamp(vDentAmount * 0.78, 0.0, 0.78));
    // 凹痕外环微暖边光
    float rimRing = smoothstep(0.12, 0.45, vDentAmount) * (1.0 - smoothstep(0.55, 0.92, vDentAmount));
    col += vec3(0.95, 0.74, 0.44) * rimRing * (0.28 + 0.45 * uWarmLamp);

    // 极心柔化避让指尖穿入硬边
    float pokeSoften = 1.0 - smoothstep(0.62, 0.96, vDentAmount) * 0.48;
    float alpha = clamp(cloudShape * uOpacity * pokeSoften, 0.0, 0.88);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createCloudDentVeil({ scene } = {}) {
  const root = new THREE.Group();
  root.name = 'R17CloudDentVeil';
  root.visible = false;
  if (scene) scene.add(root);

  const uniforms = {
    uFingerWorld: { value: new THREE.Vector3(0, 18, 0) },
    uDentDepth:   { value: 1.45 },
    uDentRadius:  { value: 1.85 },
    uDentActive:  { value: 0.0 },
    uOpacity:     { value: 0.0 },
    uWarmLamp:    { value: 0.5 },
    uTime:        { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: CLOUD_DENT_VERT,
    fragmentShader: CLOUD_DENT_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });

  // 双层错落软云片（24x24 分段，保证局部凹痕曲线圆润）
  const upperGeo = new THREE.PlaneGeometry(16, 16, 24, 24);
  upperGeo.rotateX(-Math.PI * 0.5);
  const upperMesh = new THREE.Mesh(upperGeo, mat);
  upperMesh.name = 'R17CloudLayerUpper';
  upperMesh.position.y = 0.65;
  upperMesh.renderOrder = 5;

  const lowerGeo = new THREE.PlaneGeometry(13.5, 13.5, 24, 24);
  lowerGeo.rotateX(-Math.PI * 0.5);
  const lowerMesh = new THREE.Mesh(lowerGeo, mat);
  lowerMesh.name = 'R17CloudLayerLower';
  lowerMesh.position.y = 0.0;
  lowerMesh.rotation.y = 0.65;
  lowerMesh.renderOrder = 5;

  root.add(upperMesh, lowerMesh);

  function setCloudState({ visible = false, center = null, fingerWorld = null, dentActive = 0, opacity = 0, warmLamp = 0.45 } = {}) {
    root.visible = !!visible && opacity > 0.005;
    if (center) root.position.copy(center);
    if (fingerWorld) uniforms.uFingerWorld.value.copy(fingerWorld);
    uniforms.uDentActive.value = Math.max(0, Math.min(1, dentActive));
    uniforms.uOpacity.value = Math.max(0, Math.min(1, opacity));
    uniforms.uWarmLamp.value = Math.max(0, Math.min(1, warmLamp));
  }

  function update(elapsed) {
    uniforms.uTime.value = elapsed;
  }

  function getDebugState() {
    return {
      visible: root.visible,
      dentActive: +uniforms.uDentActive.value.toFixed(3),
      opacity: +uniforms.uOpacity.value.toFixed(3),
      center: [+root.position.x.toFixed(2), +root.position.y.toFixed(2), +root.position.z.toFixed(2)],
      fingerWorld: [
        +uniforms.uFingerWorld.value.x.toFixed(2),
        +uniforms.uFingerWorld.value.y.toFixed(2),
        +uniforms.uFingerWorld.value.z.toFixed(2),
      ],
    };
  }

  return { root, setCloudState, update, getDebugState };
}
