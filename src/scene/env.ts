/**
 * The grove around the great tree: painted sky with moon and clouds, layered mountains, the
 * petal-strewn ground with a stone path, a moonlit pond, a vermilion gate, stone and paper lanterns,
 * and drifting fireflies. All procedural.
 */
import * as THREE from 'three';
import { LIGHT_FN, LIGHT_UNIFORMS, NOISE, common, litMaterial } from './shaders';

export const sky = {
  uTop: { value: new THREE.Color('#120c2e') },
  uMid: { value: new THREE.Color('#4b2a6e') },
  uHorizon: { value: new THREE.Color('#d78ab4') },
  uMoonGlow: { value: 1 },
};

export function makeSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...common, ...sky },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform float uMoonGlow;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(-0.02, 0.28, h));
        c = mix(c, uTop, smoothstep(0.25, 0.85, h));
        c = mix(c, uHorizon * 0.6, smoothstep(0.0, -0.2, h));
        // stars
        vec2 sp = vec2(atan(d.x, d.z) * 60.0, h * 120.0);
        vec2 cell = floor(sp);
        float s = hash21(cell);
        vec2 f = fract(sp) - 0.5;
        float star = step(0.985, s) * smoothstep(0.12, 0.0, length(f)) * smoothstep(0.08, 0.4, h);
        star *= 0.6 + 0.4 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
        c += vec3(1.0, 0.92, 1.0) * star * 1.4;
        // moon
        float md = dot(d, uMoonDir);
        float disc = smoothstep(0.99935, 0.99955, md);
        vec2 mp = vec2(dot(d, normalize(cross(uMoonDir, vec3(0,1,0)))), d.y - uMoonDir.y) * 60.0;
        float maria = fbm(mp * 1.3 + 3.0);
        vec3 moonC = mix(vec3(1.0, 0.95, 0.98), vec3(0.86, 0.78, 0.92), smoothstep(0.45, 0.7, maria)) * 3.2;
        float halo = pow(max(md, 0.0), 900.0) * 0.9 + pow(max(md, 0.0), 60.0) * 0.28 + pow(max(md, 0.0), 8.0) * 0.07;
        c += uMoonCol * halo * uMoonGlow;
        c = mix(c, moonC, disc);
        // thin painted clouds, lit by the moon
        vec2 cp = d.xz / max(h + 0.12, 0.05) * 1.4 + vec2(uTime * 0.008, 0.0);
        float cl = fbm(cp * 0.7);
        cl = smoothstep(0.52, 0.82, cl) * smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.5, 0.8, h));
        vec3 cloudC = mix(uMid * 1.1, uHorizon * 1.15, 0.5) + uMoonCol * pow(max(md, 0.0), 6.0) * 0.6;
        c = mix(c, cloudC, cl * 0.55 * (1.0 - disc));
        c *= 1.0 + uFever * 0.18;
        gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Layered mountain ridges, painted as silhouettes fading into the haze. */
export function makeMountains(): THREE.Group {
  const g = new THREE.Group();

  const layers = [
    { z: -330, w: 1400, h: 120, y: -6, seed: 1.3, shade: 0.55 },
    { z: -240, w: 1000, h: 70, y: -4, seed: 7.9, shade: 0.4 },
    { z: -165, w: 700, h: 42, y: -3, seed: 4.2, shade: 0.28 },
  ];

  for (const L of layers) {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...common, ...sky, uSeed: { value: L.seed }, uShade: { value: L.shade } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${LIGHT_UNIFORMS}
        uniform vec3 uHorizon;
        uniform vec3 uMid;
        uniform float uSeed;
        uniform float uShade;
        varying vec2 vUv;
        ${NOISE}
        void main(){
          float x = vUv.x * 7.0 + uSeed;
          float ridge = fbm(vec2(x, uSeed)) * 0.75 + abs(sin(x * 0.7 + uSeed)) * 0.25;
          ridge = 0.25 + ridge * 0.7;
          float a = smoothstep(ridge + 0.004, ridge - 0.004, vUv.y);
          if (a < 0.01) discard;
          vec3 base = mix(uMid * 0.55, uHorizon * 0.75, uShade);
          float mist = smoothstep(ridge, 0.0, vUv.y);
          vec3 c = mix(base, uHorizon * 0.95, mist * 0.75);
          c += uMoonCol * 0.08 * smoothstep(ridge - 0.04, ridge, vUv.y);
          gl_FragColor = vec4(max(c, vec3(0.0)), a);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.h), m);
    mesh.position.set(0, L.y + L.h / 2, L.z);
    mesh.renderOrder = -9;
    g.add(mesh);
  }
  return g;
}

/** Ground with grass, petal carpet, stone path and warm lantern light pools. */
export function makeGround(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...common },
    vertexShader: /* glsl */ `varying vec3 vWP; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      varying vec3 vWP;
      ${NOISE}
      ${LIGHT_FN}
      vec2 voro(vec2 x){
        vec2 n = floor(x), f = fract(x);
        float md = 8.0, md2 = 8.0; vec2 id = vec2(0.0);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
          vec2 g = vec2(float(i), float(j));
          vec2 o = vec2(hash21(n + g), hash21(n + g + 19.1));
          float d = length(g + o - f);
          if (d < md){ md2 = md; md = d; id = n + g; } else if (d < md2) md2 = d;
        }
        return vec2(md2 - md, hash21(id));
      }
      void main(){
        vec2 p = vWP.xz;
        float g = fbm(p * 0.18);
        vec3 grass = mix(vec3(0.045, 0.045, 0.07), vec3(0.11, 0.09, 0.15), g);
        grass *= 0.85 + 0.3 * vnoise(p * 2.5);
        // soft pink carpets under the trees, and single petals scattered everywhere
        float under = smoothstep(18.0, 3.0, length(p - vec2(0.0, -34.0)));
        float haze = smoothstep(0.45, 0.85, fbm(p * 0.25 + 4.0)) * 0.6 + under * 0.7;
        vec3 c = mix(grass, vec3(0.55, 0.28, 0.42), clamp(haze, 0.0, 1.0) * 0.55);
        vec2 pc = p * 7.0;
        vec2 cell = floor(pc);
        float h = hash21(cell);
        vec2 off = vec2(hash21(cell + 7.0), hash21(cell + 13.0)) - 0.5;
        float dens = 0.82 - haze * 0.25;
        float petal = step(dens, h) * smoothstep(0.22, 0.12, length((fract(pc) - 0.5 - off * 0.5) * vec2(1.0, 1.6)));
        c = mix(c, mix(vec3(1.0, 0.68, 0.82), vec3(1.0, 0.9, 0.95), hash21(cell + 3.0)), petal * 0.85);
        // stepping-stone path from the viewer to the tree
        float px = p.x + sin(p.y * 0.12) * 0.35;
        float onPath = smoothstep(1.25, 1.0, abs(px)) * smoothstep(7.0, 5.0, p.y) * smoothstep(-31.0, -29.0, p.y);
        vec2 vr = voro(vec2(px * 1.5, p.y * 1.2));
        float stone = smoothstep(0.05, 0.14, vr.x);
        vec3 stoneC = vec3(0.26, 0.23, 0.28) * (0.75 + vr.y * 0.4) * (0.85 + 0.3 * vnoise(p * 6.0));
        c = mix(c, mix(vec3(0.05, 0.04, 0.06), stoneC, stone), onPath);
        c = mix(c, mix(vec3(1.0, 0.7, 0.84), vec3(1.0, 0.9, 0.95), h), petal * onPath * 0.8);
        vec3 lit = c * (uGroundAmb * 1.25 + uMoonCol * 0.38) + c * lanternGlow(vWP + vec3(0.0, 0.6, 0.0)) * 1.7;
        lit = applyFog(lit, length(cameraPosition - vWP), 0.5);
        gl_FragColor = vec4(max(lit, vec3(0.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(500, 500, 1, 1), m);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** A still pond: mirrored sky colours, the moon's reflection, ripples and floating petals. */
export function makePond(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...common, ...sky },
    vertexShader: /* glsl */ `varying vec3 vWP; varying vec2 vUv; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWP;
      varying vec2 vUv;
      ${NOISE}
      ${LIGHT_FN}
      void main(){
        vec2 q = vUv - 0.5;
        float edge = smoothstep(0.5, 0.42, length(q * vec2(1.0, 1.0)) + fbm(vUv * 6.0) * 0.06);
        if (edge < 0.01) discard;
        vec3 V = normalize(cameraPosition - vWP);
        vec2 rip = vec2(vnoise(vWP.xz * 2.0 + uTime * 0.3), vnoise(vWP.xz * 2.0 - uTime * 0.25)) - 0.5;
        vec3 r = reflect(-V, normalize(vec3(rip.x * 0.08, 1.0, rip.y * 0.08)));
        float h = r.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.3, h));
        c = mix(c, uTop, smoothstep(0.3, 0.9, h));
        float md = max(dot(r, uMoonDir), 0.0);
        c += uMoonCol * (pow(md, 400.0) * 3.0 + pow(md, 30.0) * 0.4);
        c *= 0.55;
        float fres = pow(1.0 - max(V.y, 0.0), 4.0);
        c = mix(c * 0.6, c, fres * 0.7 + 0.3);
        // floating petals drifting slowly
        vec2 pp = vWP.xz * 4.0 + vec2(uTime * 0.05, uTime * 0.03);
        float pet = step(0.93, hash21(floor(pp))) * smoothstep(0.35, 0.1, length(fract(pp) - 0.5));
        c = mix(c, vec3(1.0, 0.7, 0.82) * (uSkyAmb + uMoonCol * 0.6), pet);
        c += lanternGlow(vWP + vec3(0.0, 0.8, 0.0)) * 0.05;
        c = applyFog(c, length(cameraPosition - vWP), 0.5);
        gl_FragColor = vec4(max(c, vec3(0.0)), edge * 0.95);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(9.5, 0.03, -15);
  mesh.renderOrder = 1;
  return mesh;
}

/** A vermilion shrine gate with upturned top beam. */
export function makeGate(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const red = litMaterial({
    color: '#c8243a',
    emissive: '#ff3a4a',
    emissiveAmt: 0.06,
    wrap: 0.4,
    rim: 0.35,
    rimColor: '#ff8aa0',
  });
  const black = litMaterial({ color: '#1a1418', wrap: 0.3, rim: 0.2 });
  const W = 3.4;
  const H = 5.6;
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, H, 16), red);
    pillar.position.set(s * W, H / 2, 0);
    pillar.rotation.z = s * 0.03;
    g.add(pillar);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.5, 16), black);
    foot.position.set(s * W, 0.25, 0);
    g.add(foot);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 1.2, 0.32, 0.28), red);
  nuki.position.set(0, H - 1.2, 0);
  g.add(nuki);
  // kasagi: curved, upturned top beam
  const kg = new THREE.BoxGeometry(W * 2 + 2.6, 0.5, 0.6, 40, 1, 1);
  const p = kg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (W + 1.3);
    p.setY(i, p.getY(i) + Math.pow(Math.abs(x), 3) * 0.55);
  }
  kg.computeVertexNormals();
  const kasagi = new THREE.Mesh(kg, black);
  kasagi.position.set(0, H + 0.35, 0);
  g.add(kasagi);
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 2.2, 0.32, 0.5, 30, 1, 1), red);
  const sp = shimaki.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i) / (W + 1.1);
    sp.setY(i, sp.getY(i) + Math.pow(Math.abs(x), 3) * 0.4);
  }
  shimaki.geometry.computeVertexNormals();
  shimaki.position.set(0, H - 0.05, 0);
  g.add(shimaki);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.12), black);
  plaque.position.set(0, H - 0.6, 0.05);
  g.add(plaque);
  g.scale.setScalar(scale);
  return g;
}

/** Stone lantern (ishidoro) with a warm glowing fire box. Returns the light position. */
export function makeStoneLantern(): { group: THREE.Group; light: THREE.Vector3 } {
  const g = new THREE.Group();
  const stone = litMaterial({ color: '#6d6472', wrap: 0.35, rim: 0.2, rimColor: '#ffc8a0' });
  const fire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(5) });

  const add = (geo: THREE.BufferGeometry, y: number, mat: THREE.Material = stone): void => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    g.add(m);
  };

  add(new THREE.CylinderGeometry(0.42, 0.5, 0.2, 6), 0.1);
  add(new THREE.CylinderGeometry(0.13, 0.17, 0.9, 8), 0.65);
  add(new THREE.CylinderGeometry(0.36, 0.3, 0.16, 6), 1.15);
  add(new THREE.BoxGeometry(0.34, 0.34, 0.34), 1.42, fire);
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), stone);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    post.position.set(Math.cos(a) * 0.22, 1.42, Math.sin(a) * 0.22);
    g.add(post);
  }
  add(new THREE.ConeGeometry(0.56, 0.42, 6), 1.82);
  add(new THREE.SphereGeometry(0.09, 8, 6), 2.08);
  return { group: g, light: new THREE.Vector3(0, 1.42, 0) };
}

/** Strings of glowing paper lanterns across the path. Animated sway is done on the CPU. */
export class LanternStrings {
  group = new THREE.Group();
  private inst: THREE.InstancedMesh;
  private base: { p: THREE.Vector3; ph: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();

  constructor(spans: { a: THREE.Vector3; b: THREE.Vector3; n: number; sag: number }[]) {
    const geo = new THREE.SphereGeometry(0.22, 14, 10);
    geo.scale(1, 1.3, 1);
    const colors: number[] = [];
    const tints = ['#ffdbe8', '#ffc2d6', '#fff0d8', '#ff9ec0'];
    const lineMat = new THREE.LineBasicMaterial({ color: '#2a1a28', transparent: true, opacity: 0.8 });
    for (const s of spans) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const p = s.a.clone().lerp(s.b, u);
        p.y -= Math.sin(u * Math.PI) * s.sag;
        pts.push(p);
      }
      this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      for (let i = 1; i <= s.n; i++) {
        const u = i / (s.n + 1);
        const p = s.a.clone().lerp(s.b, u);
        p.y -= Math.sin(u * Math.PI) * s.sag + 0.32;
        this.base.push({ p, ph: Math.random() * 6.28 });
        const c = new THREE.Color(tints[i % tints.length]).multiplyScalar(2.4);
        colors.push(c.r, c.g, c.b);
      }
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...common },
      vertexShader: /* glsl */ `
        attribute vec3 aCol;
        varying vec3 vCol; varying vec3 vN; varying vec3 vLP;
        void main(){ vCol = aCol; vLP = position; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying vec3 vN; varying vec3 vLP;
        void main(){
          float ribs = 0.75 + 0.25 * smoothstep(0.2, 0.0, abs(fract(vLP.y * 22.0) - 0.5));
          float caps = step(0.25, abs(vLP.y));
          vec3 c = mix(vCol * ribs, vec3(0.05, 0.03, 0.04), caps);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.inst = new THREE.InstancedMesh(geo, mat, this.base.length);
    this.inst.geometry = geo.clone();
    this.inst.geometry.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
    this.inst.frustumCulled = false;
    this.group.add(this.inst);
    this.update(0, 1);
  }

  update(t: number, wind: number): void {
    const s = new THREE.Vector3(1, 1, 1);
    this.base.forEach((b, i) => {
      const a = Math.sin(t * 1.3 + b.ph) * 0.08 * wind;
      this.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
      const p = b.p.clone();
      p.x += Math.sin(a) * 0.3;
      this.m.compose(p, this.q, s);
      this.inst.setMatrixAt(i, this.m);
    });
    this.inst.instanceMatrix.needsUpdate = true;
  }
}

/** Fireflies and spirit motes: additive glowing points drifting in the grove. */
export function makeFireflies(count: number): THREE.Points {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 34;
    pos[i * 3 + 1] = 0.4 + Math.random() * 7;
    pos[i * 3 + 2] = -Math.random() * 40 + 4;
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...common, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx;
      attribute float aSeed; varying float vA; varying float vS;
      void main(){
        vec3 p = position;
        float t = uTime * (0.2 + aSeed * 0.3) + aSeed * 60.0;
        p += vec3(sin(t) * 1.2, sin(t * 1.3 + 1.0) * 0.6, cos(t * 0.8) * 1.2);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vA = 0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 20.0);
        vS = aSeed;
        gl_PointSize = (2.0 + aSeed * 3.0) * uPx * (18.0 / max(-mv.z, 1.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vS;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 c = mix(vec3(1.0, 0.75, 0.45), vec3(1.0, 0.6, 0.85), step(0.5, vS));
        gl_FragColor = vec4(c * a * vA * 2.2, 1.0);
      }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}
