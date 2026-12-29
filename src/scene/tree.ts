/**
 * Procedural cherry trees: a gnarled, wide-spreading trunk grown recursively and merged into one
 * mesh, blossom masses as instanced puffs with fake subsurface glow, and thousands of tiny
 * five-petal flower cards on top for detail. Everything sways in the wind.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../game/rng';
import { LIGHT_FN, LIGHT_UNIFORMS, NOISE, common, litMaterial } from './shaders';

interface Grown {
  trunk: THREE.BufferGeometry;
  clusters: { p: THREE.Vector3; s: number }[];
}

/** Grow a tree. `spread` > 1 makes it wider than tall (the classic old sakura silhouette). */
function grow(seed: number, height: number, depth: number, spread: number): Grown {
  const rng = new Rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const clusters: { p: THREE.Vector3; s: number }[] = [];
  const RADIAL = 7;
  const tmp = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, d: number): void => {
    // A slightly wandering curve.
    const pts: THREE.Vector3[] = [start.clone()];
    const segs = d === 0 ? 7 : 4;
    const cur = start.clone();
    const dd = dir.clone();
    for (let i = 1; i <= segs; i++) {
      dd.x += (rng.next() - 0.5) * 0.35;
      dd.z += (rng.next() - 0.5) * 0.35;
      dd.y += (rng.next() - 0.5) * 0.15 + (d > 1 ? -0.03 : 0.02);
      dd.normalize();
      cur.addScaledVector(dd, len / segs);
      pts.push(cur.clone());
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rings = segs * 2;
    const base = pos.length / 3;
    const frames = curve.computeFrenetFrames(rings, false);
    for (let i = 0; i <= rings; i++) {
      const u = i / rings;
      const c = curve.getPointAt(u);
      const r = r0 * (1 - u * 0.55) * (d === 0 ? 1 + Math.pow(1 - u, 6) * 0.9 : 1);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      for (let k = 0; k < RADIAL; k++) {
        const a = (k / RADIAL) * Math.PI * 2;
        const bump = 1 + (d === 0 ? Math.sin(a * 3 + u * 9) * 0.08 : 0);
        tmp.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
        pos.push(c.x + tmp.x * r * bump, c.y + tmp.y * r * bump, c.z + tmp.z * r * bump);
        nor.push(tmp.x, tmp.y, tmp.z);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < RADIAL; k++) {
        const a = base + i * RADIAL + k;
        const b = base + i * RADIAL + ((k + 1) % RADIAL);
        const c2 = a + RADIAL;
        const d2 = b + RADIAL;
        idx.push(a, c2, b, b, c2, d2);
      }
    }
    const end = pts[pts.length - 1];
    if (d >= depth) {
      clusters.push({ p: end.clone(), s: 1.15 + rng.next() * 0.6 });
      clusters.push({ p: curve.getPointAt(0.55), s: 0.8 + rng.next() * 0.5 });
      return;
    }
    if (d >= depth - 2) clusters.push({ p: curve.getPointAt(0.7), s: 0.9 + rng.next() * 0.5 });
    const kids = d === 0 ? 4 : rng.chance(0.4) ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const at = d === 0 ? 0.62 + k * 0.1 : 0.55 + rng.next() * 0.45;
      const from = curve.getPointAt(Math.min(1, at));
      const ang = (k / kids) * Math.PI * 2 + rng.next() * 1.2 + d;
      const outward = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      const tilt = d === 0 ? 0.55 + rng.next() * 0.2 : 0.35 + rng.next() * 0.3;
      const nd = dd
        .clone()
        .lerp(outward, tilt * spread * 0.75)
        .normalize();
      if (d >= 2) nd.y -= 0.12 * spread; // outer branches droop a little
      nd.normalize();
      if (nd.dot(up) < -0.2) nd.y = -0.2;
      nd.normalize();
      branch(
        from,
        nd,
        len * (0.66 + rng.next() * 0.12) * (d === 0 ? spread * 0.9 : 1),
        r0 * 0.55 * (1 - at * 0.3),
        d + 1,
      );
    }
  };

  branch(
    new THREE.Vector3(0, -0.5, 0),
    new THREE.Vector3(0.05, 1, 0).normalize(),
    height * 0.42,
    height * 0.055,
    0,
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return { trunk: g, clusters };
}

/** A soft, bumpy blossom puff (shared by every tree). */
function puffGeometry(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, 2);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 5.1) * Math.sin(v.y * 4.3 + 1.0) * Math.sin(v.z * 4.7 + 2.0);
    v.multiplyScalar(1 + n * 0.1);
    v.y *= 0.78;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const blossomMat = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: {
      ...common,
      uPink: { value: new THREE.Color('#ffb3d1') },
      uDeep: { value: new THREE.Color('#d9487e') },
      uTip: { value: new THREE.Color('#fff1f7') },
    },
    vertexShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      attribute float aShade;
      varying vec3 vN;
      varying vec3 vWP;
      varying vec3 vLP;
      varying float vShade;
      void main(){
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = max(0.0, wp.y - 2.0);
        float s = sin(uTime * 0.8 + wp.x * 0.12 + wp.z * 0.09) + 0.4 * sin(uTime * 2.1 + wp.y);
        wp.x += s * (0.04 + h * 0.012) * uWind;
        wp.z += s * h * 0.006 * uWind;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vWP = wp.xyz;
        vLP = position;
        vShade = aShade;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform vec3 uPink;
      uniform vec3 uDeep;
      uniform vec3 uTip;
      varying vec3 vN;
      varying vec3 vWP;
      varying vec3 vLP;
      varying float vShade;
      ${NOISE}
      ${LIGHT_FN}
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vWP);
        float fv = max(dot(n, V), 0.0);
        // flowery, lacy silhouette instead of a hard ball edge
        float fl = vnoise3(vWP * 5.0) * 0.55 + vnoise3(vWP * 13.0) * 0.45;
        if (fl < (1.0 - fv) * 0.95 - 0.28) discard;
        float bloomTone = smoothstep(0.25, 0.8, fl);
        vec3 albedo = mix(uDeep, uPink, 0.35 + 0.65 * smoothstep(-0.4, 0.9, n.y * 0.6 + bloomTone * 0.6));
        albedo = mix(albedo, uTip, smoothstep(0.62, 0.9, fl) * 0.55);
        albedo *= 0.88 + vShade * 0.24;
        float nd = dot(n, uMoonDir);
        float diff = clamp((nd + 0.9) / 1.9, 0.0, 1.0);
        vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
        float sss = pow(clamp(dot(-V, uMoonDir), 0.0, 1.0), 3.0) * 0.8;
        float rim = pow(1.0 - fv, 2.0);
        // self-shadow towards the inside of the canopy
        float occ = mix(0.55, 1.0, smoothstep(-0.6, 0.6, dot(n, normalize(vLP + vec3(0.0, 0.4, 0.0)))));
        vec3 c = albedo * (amb * 1.05 + uMoonCol * diff * 0.75 + lanternGlow(vWP) * 0.8) * occ;
        c += uPink * sss * uMoonCol * 0.6;
        c += uTip * rim * 0.28 * uMoonCol;
        c *= 1.0 + uFever * 0.12;
        c = applyFog(c, length(cameraPosition - vWP), vWP.y);
        gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
      }`,
  });

/** Canvas texture of one five-petal sakura flower. */
export function flowerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(32, 32);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * Math.PI * 2);
    const grad = g.createLinearGradient(0, 0, 0, -30);
    grad.addColorStop(0, '#ff8fbd');
    grad.addColorStop(0.5, '#ffd3e6');
    grad.addColorStop(1, '#fff6fa');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-13, -8, -12, -26, -4, -29);
    g.lineTo(0, -25);
    g.lineTo(4, -29);
    g.bezierCurveTo(12, -26, 13, -8, 0, 0);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#e0457f';
  g.beginPath();
  g.arc(0, 0, 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffe28a';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * 6, Math.sin(a) * 6, 1.3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Camera-facing flower cards scattered over the blossom puffs. */
function flowerCards(
  clusters: { p: THREE.Vector3; s: number }[],
  scale: number,
  perCluster: number,
  seed: number,
  tex: THREE.Texture,
): THREE.Mesh {
  const rng = new Rng(seed);
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const offs: number[] = [];
  const data: number[] = [];
  for (const c of clusters) {
    for (let i = 0; i < perCluster; i++) {
      const u = rng.next() * Math.PI * 2;
      const v = Math.acos(rng.next() * 2 - 1);
      const r = c.s * scale * (0.85 + rng.next() * 0.35);
      offs.push(
        c.p.x + Math.sin(v) * Math.cos(u) * r,
        c.p.y + Math.cos(v) * r * 0.8,
        c.p.z + Math.sin(v) * Math.sin(u) * r,
      );
      data.push(0.16 + rng.next() * 0.16, rng.next() * 6.28, rng.next());
    }
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(offs), 3));
  g.setAttribute('aData', new THREE.InstancedBufferAttribute(new Float32Array(data), 3));
  g.instanceCount = offs.length / 3;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...common, uMap: { value: tex } },
    transparent: false,
    alphaTest: 0.5,
    vertexShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      attribute vec3 aOff;
      attribute vec3 aData;
      varying vec2 vUv;
      varying float vTone;
      varying vec3 vWP;
      void main(){
        vec4 wp = modelMatrix * vec4(aOff, 1.0);
        float h = max(0.0, wp.y - 2.0);
        float s = sin(uTime * 0.8 + wp.x * 0.12 + wp.z * 0.09) + 0.4 * sin(uTime * 2.1 + wp.y);
        wp.x += s * (0.04 + h * 0.012) * uWind;
        wp.z += s * h * 0.006 * uWind;
        vec4 mv = viewMatrix * wp;
        float a = aData.y + sin(uTime * 0.5 + aData.z * 6.0) * 0.3;
        vec2 q = vec2(cos(a) * position.x - sin(a) * position.y, sin(a) * position.x + cos(a) * position.y);
        mv.xy += q * aData.x;
        vUv = uv;
        vTone = aData.z;
        vWP = wp.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vTone;
      varying vec3 vWP;
      ${NOISE}
      ${LIGHT_FN}
      void main(){
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.5) discard;
        vec3 albedo = t.rgb * t.rgb * mix(0.85, 1.15, vTone);
        vec3 c = albedo * (uSkyAmb * 1.2 + uMoonCol * 0.75 + lanternGlow(vWP) * 0.8);
        c *= 1.0 + uFever * 0.15;
        c = applyFog(c, length(cameraPosition - vWP), vWP.y);
        gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

let sharedPuff: THREE.BufferGeometry | null = null;
let sharedFlower: THREE.Texture | null = null;

export interface Tree {
  group: THREE.Group;
  /** Blossom cluster centres in world space (spirits emerge from here). */
  canopy: THREE.Vector3[];
}

export function makeTree(opts: {
  seed: number;
  height: number;
  depth: number;
  spread: number;
  flowers: number;
  puffScale?: number;
}): Tree {
  sharedPuff ??= puffGeometry();
  sharedFlower ??= flowerTexture();
  const g = grow(opts.seed, opts.height, opts.depth, opts.spread);
  const group = new THREE.Group();
  const bark = litMaterial({ color: '#4a2f3a', wrap: 0.4, rim: 0.25, rimColor: '#ff9ac4', bark: true });
  const trunk = new THREE.Mesh(g.trunk, bark);
  group.add(trunk);
  const ps = opts.puffScale ?? opts.height * 0.075;
  const rng = new Rng(opts.seed ^ 0x5bd1e995);
  const puffs: { p: THREE.Vector3; s: number }[] = [];
  for (const c of g.clusters) {
    const n = 1 + (rng.next() < 0.45 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      puffs.push({
        p: c.p
          .clone()
          .add(
            new THREE.Vector3(
              (rng.next() - 0.5) * ps * 1.6,
              (rng.next() - 0.3) * ps * 0.9,
              (rng.next() - 0.5) * ps * 1.6,
            ),
          ),
        s: c.s * ps * (0.75 + rng.next() * 0.5),
      });
    }
  }
  const inst = new THREE.InstancedMesh(sharedPuff, blossomMat(), puffs.length);
  const shade = new Float32Array(puffs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  puffs.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(rng.next() * 0.6, rng.next() * 6.28, rng.next() * 0.6));
    m.compose(p.p, q, new THREE.Vector3(p.s, p.s * (0.8 + rng.next() * 0.3), p.s));
    inst.setMatrixAt(i, m);
    shade[i] = rng.next();
  });
  inst.geometry = sharedPuff.clone();
  inst.geometry.setAttribute('aShade', new THREE.InstancedBufferAttribute(shade, 1));
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  group.add(inst);
  if (opts.flowers > 0) group.add(flowerCards(puffs, 1.0, opts.flowers, opts.seed + 7, sharedFlower));
  return { group, canopy: puffs.map((p) => p.p) };
}
