import * as THREE from "../../vendor/three.module.min.js";

export function group(name = "") {
  const g = new THREE.Group();
  if (name) g.name = name;
  return g;
}

export function box(w, h, d, material, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function bevelBox(w, h, d, bevel = 0.008, material, x = 0, y = 0, z = 0, opts = {}) {
  const b = Math.min(bevel, Math.min(w, h, d) * 0.25);
  const hw = Math.max(0.002, w / 2 - b);
  const hh = Math.max(0.002, h / 2 - b);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const depth = Math.max(0.002, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: opts.segments ?? 2,
  });
  geo.center();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function plane(w, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? false;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function sphere(radius, material, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, opts.ws ?? 18, opts.hs ?? 12), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function cylinder(rt, rb, h, material, x = 0, y = 0, z = 0, segs = 18, opts = {}) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, segs, 1, opts.openEnded ?? false),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function torus(radius, tubeR, material, x = 0, y = 0, z = 0, radSegs = 8, tubSegs = 28, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeR, radSegs, tubSegs), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function lathe(profilePairs, material, segs = 24, opts = {}) {
  const pts = profilePairs.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function tube(points, radius, material, tubularSegs = 28, radialSegs = 8, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, opts.closed ?? false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function pillowMesh(w, h, d, material, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d, 12, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = x / (w * 0.5), ny = y / (h * 0.5), nz = z / (d * 0.5);
    const pinch = 1.0 - 0.16 * (nx * nx * ny * ny);
    const puff = 1.0 + 0.34 * Math.cos(nx * Math.PI * 0.5) * Math.cos(ny * Math.PI * 0.5);
    const crease = Math.sin(nx * 6.0 + ny * 3.5) * 0.004;
    pos.setXYZ(i, x * pinch, y * pinch, z * puff + crease);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  return mesh;
}

export function createStarGeometry(points = 5, outerR = 0.14, innerR = 0.058, depth = 0.028) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: depth * 0.25,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createGlowSprite(texture, color, size, opacity = 0.7) {
  const mat = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(size, size, 1);
  sprite.userData.noBatch = true;
  return sprite;
}

export function setInteractive(object, action) {
  object.userData.interaction = action;
  object.traverse((child) => {
    child.userData.interaction = action;
  });
  return object;
}

// 柔和接地接触暗影贴花（Contact AO，配合 N8AO 让家具牢牢“压”在地面/地毯上）
export function contactShadowDecal(w, d, material, x = 0, z = 0, y = 0.0018, opacity = 0.72) {
  const mat = opacity === 0.72 ? material : material.clone();
  if (opacity !== 0.72) mat.opacity = opacity;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  mesh.userData.noBatch = true;
  return mesh;
}

// 统一精确贴面函数：支持普通 Mesh 与 InstancedMesh，误差 < 0.1 mm
export function snapToLocalY(obj, targetY, referenceParent = null) {
  obj.updateMatrixWorld(true);
  const parent = referenceParent || obj.parent;
  const inv = parent ? parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  const rel = new THREE.Matrix4();
  let minY = Infinity;
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.visible) return;
    let bb;
    if (o.isInstancedMesh) {
      if (!o.boundingBox) o.computeBoundingBox();
      bb = o.boundingBox;
    } else {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      bb = o.geometry.boundingBox;
    }
    if (!bb) return;
    rel.multiplyMatrices(inv, o.matrixWorld);
    const e = rel.elements;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? bb.max.x : bb.min.x;
      const y = i & 2 ? bb.max.y : bb.min.y;
      const z = i & 4 ? bb.max.z : bb.min.z;
      const ly = e[1] * x + e[5] * y + e[9] * z + e[13];
      if (ly < minY) minY = ly;
    }
  });
  if (Number.isFinite(minY)) {
    obj.position.y += targetY - minY;
    obj.updateMatrixWorld(true);
  }
  return obj;
}
