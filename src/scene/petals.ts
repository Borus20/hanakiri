/**
 * Petals: thousands drifting through the air (animated entirely on the GPU), and bursts of petals
 * and ink when a spirit is cut (a small CPU particle pool).
 */
import * as THREE from 'three';
import { LIGHT_UNIFORMS, common } from './shaders';

/** A single petal: a notched teardrop, slightly cupped. */
export function petalGeometry(size = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-0.55, 0.25, -0.5, 0.85, -0.14, 1.0);
  s.lineTo(0, 0.88);
  s.lineTo(0.14, 1.0);
  s.bezierCurveTo(0.5, 0.85, 0.55, 0.25, 0, 0);
  const g = new THREE.ShapeGeometry(s, 4);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setXYZ(i, x * size, (y - 0.5) * size, x * x * 0.6 * size);
  }
  g.computeVertexNormals();
  return g;
}

export class PetalRain {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  readonly max: number;

  constructor(count: number) {
    this.max = count;
    const base = petalGeometry(0.07);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('normal', base.attributes.normal);
    g.setAttribute('uv', base.attributes.uv);
    const a = new Float32Array(count * 4);
    const b = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      a[i * 4] = Math.random();
      a[i * 4 + 1] = Math.random();
      a[i * 4 + 2] = Math.random();
      a[i * 4 + 3] = 0.6 + Math.random() * 0.8; // size
      b[i * 4] = Math.random() * 2 - 1;
      b[i * 4 + 1] = Math.random() * 2 - 1;
      b[i * 4 + 2] = Math.random() * 2 - 1;
      b[i * 4 + 3] = Math.random();
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = count;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...common,
        uBox: { value: new THREE.Vector3(30, 14, 46) },
        uCenter: { value: new THREE.Vector3(0, 6, -16) },
        uFall: { value: 0 },
        uDrift: { value: 0 },
      },
      vertexShader: /* glsl */ `
        ${LIGHT_UNIFORMS}
        uniform vec3 uBox;
        uniform vec3 uCenter;
        uniform float uFall;
        uniform float uDrift;
        attribute vec4 aA;
        attribute vec4 aB;
        varying vec3 vN;
        varying vec3 vWP;
        varying float vTone;
        mat3 rot(vec3 ax, float a){
          ax = normalize(ax); float s = sin(a), c = cos(a), oc = 1.0 - c;
          return mat3(oc*ax.x*ax.x + c, oc*ax.x*ax.y + ax.z*s, oc*ax.z*ax.x - ax.y*s,
                      oc*ax.x*ax.y - ax.z*s, oc*ax.y*ax.y + c, oc*ax.y*ax.z + ax.x*s,
                      oc*ax.z*ax.x + ax.y*s, oc*ax.y*ax.z - ax.x*s, oc*ax.z*ax.z + c);
        }
        void main(){
          float speed = 0.55 + aB.w * 0.5;
          vec3 p = (aA.xyz - 0.5) * uBox;
          p.y -= uFall * speed;
          p.x += uDrift * (0.6 + aB.w * 0.6) + sin(uTime * 0.7 + aB.x * 9.0) * 0.6;
          p.z += sin(uTime * 0.5 + aB.y * 7.0) * 0.5;
          p = mod(p + uBox * 0.5, uBox) - uBox * 0.5;
          vec3 wp = uCenter + p;
          mat3 R = rot(aB.xyz + vec3(0.01), uTime * (1.0 + aB.w * 2.0) * (0.6 + uWind * 0.4) + aB.x * 6.0);
          // petals right in front of the lens would blur into a milky veil: shrink them away
          float dc = length(wp - cameraPosition);
          vec3 lp = R * (position * aA.w) * smoothstep(2.5, 6.5, dc);
          vN = normalize(R * normal);
          vWP = wp + lp;
          vTone = aB.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT_UNIFORMS}
        varying vec3 vN;
        varying vec3 vWP;
        varying float vTone;
        void main(){
          vec3 n = normalize(vN);
          vec3 V = normalize(cameraPosition - vWP);
          if (dot(n, V) < 0.0) n = -n;
          vec3 albedo = mix(vec3(1.0, 0.62, 0.78), vec3(1.0, 0.92, 0.96), vTone);
          float diff = clamp((dot(n, uMoonDir) + 0.5) / 1.5, 0.0, 1.0);
          float trans = pow(clamp(dot(-V, uMoonDir), 0.0, 1.0), 2.0) * 0.6;
          vec3 c = albedo * (uSkyAmb * 1.1 + uMoonCol * (diff * 0.6 + trans * 0.8));
          c *= 1.0 + uFever * 0.3;
          float d = length(cameraPosition - vWP);
          c = mix(c, uFogCol, smoothstep(uFogNear, uFogFar, d) * 0.8);
          gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
  }

  private fall = 0;
  private drift = 0;

  update(dt: number, wind: number, storm: number): void {
    this.fall += dt * (0.9 + storm * 2.2);
    this.drift += dt * (0.35 + wind * 0.3 + storm * 3.2);
    this.mat.uniforms.uFall.value = this.fall;
    this.mat.uniforms.uDrift.value = this.drift;
  }

  setCount(n: number): void {
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(this.max, n);
  }
}

interface P {
  alive: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Euler;
  w: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  ink: boolean;
}

/** Petal and ink-drop bursts. */
export class Bursts {
  mesh: THREE.InstancedMesh;
  private ps: P[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private col = new THREE.Color();
  private next = 0;

  constructor(n = 500) {
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(petalGeometry(0.12), mat, n);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      this.ps.push({
        alive: false,
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        r: new THREE.Euler(),
        w: new THREE.Vector3(),
        life: 0,
        max: 1,
        size: 1,
        ink: false,
      });
      this.m.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.col.set(0, 0, 0));
    }
  }

  emit(
    at: THREE.Vector3,
    n: number,
    opts: { speed?: number; dir?: THREE.Vector3; colors: THREE.Color[]; ink?: number; up?: number },
  ): void {
    for (let k = 0; k < n; k++) {
      const p = this.ps[this.next];
      const i = this.next;
      this.next = (this.next + 1) % this.ps.length;
      p.alive = true;
      p.p.copy(at);
      const sp = (opts.speed ?? 3) * (0.4 + Math.random() * 0.8);
      p.v
        .set(Math.random() - 0.5, Math.random() - 0.3 + (opts.up ?? 0.4), Math.random() - 0.5)
        .normalize()
        .multiplyScalar(sp);
      if (opts.dir) p.v.addScaledVector(opts.dir, sp * 0.8);
      p.v.z *= 0.35; // keep bursts out of the lens: near the camera they blur into big blobs
      p.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.w.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
      p.max = p.life = 0.8 + Math.random() * 0.9;
      p.ink = Math.random() < (opts.ink ?? 0);
      p.size = p.ink ? 0.22 + Math.random() * 0.3 : 0.6 + Math.random() * 0.9;
      const c = p.ink ? this.col.set('#1c0f22') : this.col.copy(opts.colors[k % opts.colors.length]);
      this.mesh.setColorAt(i, c);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    this.ps.forEach((p, i) => {
      if (!p.alive) return;
      any = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, this.m);
        return;
      }
      p.v.y -= (p.ink ? 6 : 1.6) * dt;
      p.v.multiplyScalar(p.ink ? 0.99 : 0.965);
      p.p.addScaledVector(p.v, dt);
      if (p.p.z > 4.6) {
        p.p.z = 4.6;
        p.v.z = Math.min(p.v.z, 0);
      }
      p.r.x += p.w.x * dt;
      p.r.y += p.w.y * dt;
      p.r.z += p.w.z * dt;
      this.q.setFromEuler(p.r);
      const k = p.size * Math.min(1, p.life / (p.max * 0.4));
      this.s.set(k, k, k);
      this.m.compose(p.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
