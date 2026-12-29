/**
 * Kagebana — the shadow-blossom spirits — plus the sacred lanterns and the golden koi.
 * A spirit is an ink body with a glowing rim, a painted paper mask and a smoky tail. When cut, it
 * splits along the stroke into two halves that drift apart and dissolve.
 */
import * as THREE from 'three';
import type { Night } from '../game/chart';
import type { LiveNote } from '../game/session';
import { NOISE, common } from './shaders';

// layout & motion (shared with hit testing)
export interface Layout {
  /** Half extents of the area spirits cross, in world units on the cutting plane. */
  rangeX: number;
  rangeY: number;
  /** Spirit radius in world units. */
  r: number;
  planeZ: number;
  center: THREE.Vector3;
  spawn: THREE.Vector3[];
  gale: boolean;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function hashId(id: number, k: number): number {
  const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Where a note is on the cutting plane. */
export function planePoint(n: LiveNote, L: Layout, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(L.center.x + n.x * L.rangeX, L.center.y + n.y * L.rangeY, L.planeZ);
}

/**
 * World position of a note at time `now`. Before its beat it flies from the great tree to its spot
 * on the plane; afterwards it keeps drifting forward.
 */
export function notePos(
  n: LiveNote,
  now: number,
  night: Night,
  L: Layout,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const end = planePoint(n, L, tmpB);
  if (n.kind === 'koi') {
    const dur = n.dur ?? 1;
    const k = (now - (n.t - dur / 2)) / dur; // 0..1 across the screen
    const dir = n.dir ?? 1;
    const span = L.rangeX * 1.6 + 1.2;
    out.set(
      L.center.x + dir * (k * 2 - 1) * span,
      end.y + Math.sin(k * Math.PI * 2) * L.rangeY * 0.25,
      L.planeZ - 0.4,
    );
    return out;
  }
  if (n.state === 'cracked' && n.t2 !== undefined) {
    const k = THREE.MathUtils.clamp((now - n.t) / (n.t2 - n.t), 0, 1.2);
    out.copy(end);
    out.z -= Math.sin(Math.min(1, k) * Math.PI) * 1.8;
    out.y += Math.sin(Math.min(1, k) * Math.PI) * 0.25;
    if (k > 1) out.z += (k - 1) * 6;
    return out;
  }
  const ap = night.approach * (n.kind === 'lantern' ? 1.6 : 1);
  const u = 1 - (n.t - now) / ap;
  const start = L.spawn[Math.floor(hashId(n.id, 1) * L.spawn.length)] ?? tmpA.set(0, 6, -30);
  const side = (hashId(n.id, 2) - 0.5) * (L.gale ? 9 : 3);
  const ctrl = tmpC.copy(start).lerp(end, 0.55);
  ctrl.x += side;
  ctrl.y += 1.5 + hashId(n.id, 3) * 1.5;
  if (u <= 1) {
    const e = Math.max(0, u);
    const a = 1 - e;
    out.set(
      a * a * start.x + 2 * a * e * ctrl.x + e * e * end.x,
      a * a * start.y + 2 * a * e * ctrl.y + e * e * end.y,
      a * a * start.z + 2 * a * e * ctrl.z + e * e * end.z,
    );
    if (L.gale) out.x += Math.sin(e * Math.PI) * Math.sin(now * 2 + n.id) * 0.25;
    return out;
  }
  // past the plane: carry on along the final tangent
  const tx = 2 * (end.x - ctrl.x);
  const ty = 2 * (end.y - ctrl.y);
  const tz = 2 * (end.z - ctrl.z);
  const k = u - 1;
  return out.set(end.x + tx * k * 0.15, end.y + ty * k * 0.15, end.z + tz * k * 0.35);
}

// textures
function canvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Face = 'calm' | 'sly' | 'sleepy' | 'gasp' | 'oni' | 'blank' | 'sun' | 'moon' | 'ghost';

function maskTexture(face: Face): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  const oni = face === 'oni';
  const grad = g.createRadialGradient(118, 100, 10, 128, 128, 128);
  if (oni) {
    grad.addColorStop(0, '#ff6a5a');
    grad.addColorStop(0.7, '#d42a3a');
    grad.addColorStop(1, '#7a1020');
  } else if (face === 'ghost') {
    grad.addColorStop(0, '#f4f0ff');
    grad.addColorStop(1, '#a99cd0');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#f7eef2');
    grad.addColorStop(1, '#d9c3cf');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const ink = oni ? '#2a0508' : '#2a1426';
  const red = '#e0283e';
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const brush = (w: number, col: string, f: () => void): void => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    f();
    g.stroke();
  };

  const blush = (): void => {
    g.fillStyle = 'rgba(255,110,150,0.35)';
    for (const x of [72, 184]) {
      g.beginPath();
      g.ellipse(x, 158, 22, 12, 0, 0, Math.PI * 2);
      g.fill();
    }
  };

  switch (face) {
    case 'calm':
      blush();
      brush(9, ink, () => {
        g.moveTo(66, 118);
        g.quadraticCurveTo(88, 136, 110, 118);
        g.moveTo(146, 118);
        g.quadraticCurveTo(168, 136, 190, 118);
      });
      brush(6, red, () => {
        g.moveTo(112, 182);
        g.quadraticCurveTo(128, 194, 144, 182);
      });
      g.fillStyle = red;
      g.beginPath();
      g.arc(128, 62, 9, 0, Math.PI * 2);
      g.fill();
      break;
    case 'sly':
      brush(8, ink, () => {
        g.moveTo(62, 112);
        g.quadraticCurveTo(88, 100, 114, 120);
        g.moveTo(142, 120);
        g.quadraticCurveTo(168, 100, 194, 112);
      });
      brush(5, red, () => {
        g.moveTo(58, 108);
        g.lineTo(40, 96);
        g.moveTo(198, 108);
        g.lineTo(216, 96);
      });
      brush(5, red, () => {
        g.moveTo(60, 150);
        g.lineTo(92, 160);
        g.moveTo(60, 166);
        g.lineTo(90, 172);
        g.moveTo(196, 150);
        g.lineTo(164, 160);
        g.moveTo(196, 166);
        g.lineTo(166, 172);
      });
      brush(5, ink, () => {
        g.moveTo(108, 186);
        g.quadraticCurveTo(128, 200, 148, 186);
      });
      break;
    case 'sleepy':
      blush();
      brush(8, ink, () => {
        g.moveTo(64, 124);
        g.lineTo(108, 124);
        g.moveTo(148, 124);
        g.lineTo(192, 124);
      });
      g.fillStyle = ink;
      g.beginPath();
      g.ellipse(128, 184, 9, 11, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case 'gasp':
      blush();
      g.fillStyle = ink;
      for (const x of [88, 168]) {
        g.beginPath();
        g.ellipse(x, 120, 13, 17, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fff';
      for (const x of [92, 172]) {
        g.beginPath();
        g.arc(x, 113, 5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = red;
      g.beginPath();
      g.ellipse(128, 182, 12, 9, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case 'oni':
      brush(12, ink, () => {
        g.moveTo(56, 92);
        g.lineTo(110, 112);
        g.moveTo(200, 92);
        g.lineTo(146, 112);
      });
      g.fillStyle = '#ffd84a';
      for (const x of [86, 170]) {
        g.beginPath();
        g.ellipse(x, 130, 16, 11, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = ink;
      for (const x of [86, 170]) {
        g.beginPath();
        g.arc(x, 130, 6, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = ink;
      g.beginPath();
      g.moveTo(80, 176);
      g.quadraticCurveTo(128, 214, 176, 176);
      g.quadraticCurveTo(128, 196, 80, 176);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(96, 182);
      g.lineTo(104, 200);
      g.lineTo(110, 186);
      g.fill();
      g.beginPath();
      g.moveTo(160, 182);
      g.lineTo(152, 200);
      g.lineTo(146, 186);
      g.fill();
      break;
    case 'sun':
    case 'moon':
      blush();
      brush(8, ink, () => {
        g.moveTo(68, 122);
        g.quadraticCurveTo(88, 136, 108, 122);
        g.moveTo(148, 122);
        g.quadraticCurveTo(168, 136, 188, 122);
      });
      g.fillStyle = face === 'sun' ? '#ff9a2a' : '#5a8cff';
      g.beginPath();
      if (face === 'sun') g.arc(128, 64, 16, 0, Math.PI * 2);
      else {
        g.arc(128, 64, 17, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#f7eef2';
        g.beginPath();
        g.arc(136, 58, 15, 0, Math.PI * 2);
      }
      g.fill();
      brush(5, red, () => {
        g.moveTo(114, 182);
        g.quadraticCurveTo(128, 192, 142, 182);
      });
      break;
    case 'ghost':
      g.fillStyle = 'rgba(40,20,70,0.85)';
      for (const x of [88, 168]) {
        g.beginPath();
        g.ellipse(x, 122, 16, 20, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath();
      g.ellipse(128, 186, 10, 14, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case 'blank':
      g.strokeStyle = 'rgba(224,40,62,0.5)';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(128, 128, 112, 0, Math.PI * 2);
      g.stroke();
      break;
  }
  return tex(c);
}

/** A bold brush-stroke arrow pointing right. */
function arrowTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  g.translate(128, 128);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const stroke = (col: string, w: number): void => {
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-92, 6);
    g.bezierCurveTo(-40, -4, 10, 4, 52, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(96, 0);
    g.lineTo(26, -50);
    g.quadraticCurveTo(44, 0, 26, 50);
    g.closePath();
    g.fill();
  };

  stroke('rgba(255,255,255,0.95)', 46);
  stroke('#c8102e', 30);
  g.strokeStyle = '#2a0610';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-80, 6);
  g.bezierCurveTo(-30, 0, 10, 4, 40, 1);
  g.stroke();
  return tex(c);
}

/** Paper lantern crest: a five-petal emblem in a circle. */
function crestTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  g.fillStyle = '#fff3dc';
  g.fillRect(0, 0, 256, 256);
  // paper ribs
  g.strokeStyle = 'rgba(150,90,40,0.25)';
  g.lineWidth = 3;
  for (let y = 8; y < 256; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  g.translate(128, 128);
  g.strokeStyle = '#c8102e';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(0, 0, 70, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#c8102e';
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * Math.PI * 2);
    g.beginPath();
    g.ellipse(0, -28, 15, 26, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#fff3dc';
  g.beginPath();
  g.arc(0, 0, 9, 0, Math.PI * 2);
  g.fill();
  return tex(c);
}

// materials
const CLIP = /* glsl */ `
uniform vec4 uClip;
uniform float uDissolve;
varying vec3 vOP;
void clipAndDissolve(out float edge){
  if (uClip.w > 0.5 && dot(vOP, uClip.xyz) < 0.0) discard;
  float n = vnoise3(vOP * 4.0) * 0.7 + vnoise3(vOP * 11.0) * 0.3;
  if (n < uDissolve) discard;
  edge = smoothstep(uDissolve + 0.08, uDissolve, n) * step(0.001, uDissolve);
}
`;

function bodyMat(core: string, rim: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: common.uTime,
      uClip: { value: new THREE.Vector4(0, 1, 0, 0) },
      uDissolve: { value: 0 },
      uOpacity: { value: 1 },
      uCore: { value: new THREE.Color(core) },
      uRim: { value: new THREE.Color(rim) },
      uGlow: { value: 1 },
      uSeed: { value: Math.random() * 10 },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uSeed;
      varying vec3 vOP; varying vec3 vN; varying vec3 vWP;
      ${NOISE}
      void main(){
        vec3 p = position;
        float w = vnoise3(p * 2.2 + vec3(uTime * 0.9 + uSeed)) - 0.5;
        p += normal * w * 0.22;
        vOP = position;
        vN = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWP = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform vec3 uCore; uniform vec3 uRim; uniform float uGlow; uniform float uSeed; uniform float uFlash;
      varying vec3 vN; varying vec3 vWP;
      ${NOISE}
      ${CLIP}
      void main(){
        float edge;
        clipAndDissolve(edge);
        vec3 V = normalize(cameraPosition - vWP);
        vec3 n = normalize(vN);
        float fr = pow(1.0 - abs(dot(n, normalize((viewMatrix * vec4(V, 0.0)).xyz))), 2.2);
        float sw = fbm3(vOP * 2.5 + vec3(0.0, -uTime * 0.6, uSeed));
        vec3 c = mix(uCore * 0.5, uCore * 1.6, sw);
        c += uRim * fr * 2.6 * uGlow;
        c += uRim * edge * 6.0;
        c += vec3(1.0, 0.9, 0.95) * uFlash * 3.0;
        float a = uOpacity * mix(0.92, 1.0, fr);
        gl_FragColor = vec4(max(c, vec3(0.0)), a);
      }`,
  });
}

function maskMat(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: common.uTime,
      uMoonDir: common.uMoonDir,
      uMoonCol: common.uMoonCol,
      uSkyAmb: common.uSkyAmb,
      uMap: { value: map },
      uClip: { value: new THREE.Vector4(0, 1, 0, 0) },
      uDissolve: { value: 0 },
      uOpacity: { value: 1 },
      uFlash: { value: 0 },
      uTint: { value: new THREE.Color('#ffffff') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vOP; varying vec2 vUv; varying vec3 vN;
      void main(){ vOP = position; vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uOpacity; uniform float uFlash; uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform vec3 uSkyAmb; uniform vec3 uTint;
      varying vec2 vUv; varying vec3 vN;
      ${NOISE}
      ${CLIP}
      void main(){
        float edge;
        clipAndDissolve(edge);
        vec4 t = texture2D(uMap, vUv);
        vec3 alb = t.rgb * t.rgb * uTint;
        vec3 n = normalize(vN);
        float d = clamp(dot(n, uMoonDir) * 0.5 + 0.6, 0.0, 1.0);
        vec3 c = alb * (0.55 + uSkyAmb * 0.5 + uMoonCol * d * 0.55);
        c += vec3(1.0, 0.5, 0.7) * edge * 5.0;
        c += vec3(1.0, 0.95, 0.97) * uFlash * 2.5;
        gl_FragColor = vec4(max(c, vec3(0.0)), uOpacity);
      }`,
  });
}

function ringMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: common.uTime,
      uColor: { value: new THREE.Color('#ff8ac0') },
      uOpacity: { value: 0 },
      uNear: { value: 0 },
      uScale: { value: 3 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uOpacity; uniform float uNear; uniform float uScale;
      varying vec2 vUv;
      void main(){
        float d = length(vUv);
        float w = 0.035 * (1.0 + uScale * 0.25);
        float ring = smoothstep(w, 0.0, abs(d - 0.9));
        float glow = smoothstep(0.3, 0.0, abs(d - 0.9)) * 0.35;
        // five petal marks riding the ring
        float a = atan(vUv.y, vUv.x) + uTime * 0.8;
        float marks = smoothstep(0.86, 0.98, cos(a * 5.0)) * smoothstep(0.12, 0.0, abs(d - 0.9));
        vec3 col = mix(uColor, vec3(1.0, 0.96, 0.98), uNear);
        float a2 = (ring * (1.2 + uNear * 2.5) + glow + marks * 1.3) * uOpacity;
        gl_FragColor = vec4(col * a2 * 1.6, 1.0);
      }`,
  });
}

function tailMat(col: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: common.uTime,
      uCol: { value: new THREE.Color(col) },
      uOpacity: { value: 1 },
      uSeed: { value: Math.random() * 10 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uCol; uniform float uOpacity; uniform float uSeed;
      varying vec2 vUv;
      ${NOISE}
      void main(){
        float n = fbm(vec2(vUv.x * 6.0 + uSeed, vUv.y * 3.0 - uTime * 2.0));
        float a = smoothstep(0.0, 0.25, vUv.y) * smoothstep(0.35, 0.65, n + vUv.y * 0.35) * uOpacity * 0.8;
        vec3 c = mix(vec3(0.06, 0.02, 0.08), uCol * 1.5, smoothstep(0.55, 0.8, n) * vUv.y);
        gl_FragColor = vec4(c, a);
      }`,
  });
}

// geometries (shared)
const GEO = {
  body: new THREE.IcosahedronGeometry(1, 3),
  mask: ((): THREE.BufferGeometry => {
    const g = new THREE.SphereGeometry(1.08, 32, 12, 0, Math.PI * 2, 0, 0.86);
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const R = Math.sin(0.86) * 1.08;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / R / 2 + 0.5, p.getY(i) / R / 2 + 0.5);
    return g;
  })(),
  arrow: new THREE.PlaneGeometry(1.5, 1.5),
  ring: new THREE.PlaneGeometry(2, 2),
  tail: ((): THREE.BufferGeometry => {
    const g = new THREE.ConeGeometry(0.85, 3.2, 16, 6, true);
    g.rotateX(-Math.PI / 2); // tip points to -z
    g.translate(0, 0, -1.4);
    return g;
  })(),
  horn: ((): THREE.BufferGeometry => {
    const g = new THREE.ConeGeometry(0.16, 0.55, 10);
    g.translate(0, 0.27, 0);
    return g;
  })(),
  thread: new THREE.PlaneGeometry(1, 1),
};

const KIND_STYLE: Record<string, { core: string; rim: string; ring: string; faces: Face[] }> = {
  wisp: { core: '#3a1240', rim: '#ff5fa8', ring: '#ff8ac0', faces: ['calm', 'sly', 'sleepy', 'gasp'] },
  arrow: { core: '#3d1a10', rim: '#ffa040', ring: '#ffc070', faces: ['blank'] },
  twin: { core: '#16204a', rim: '#7fc8ff', ring: '#9fd8ff', faces: ['sun', 'moon'] },
  oni: { core: '#4a0a14', rim: '#ff3a3a', ring: '#ff6a5a', faces: ['oni'] },
  ghost: { core: '#2a2050', rim: '#c9b0ff', ring: '#d8c8ff', faces: ['ghost'] },
};

let TEX: { faces: Record<Face, THREE.Texture>; arrow: THREE.Texture; crest: THREE.Texture } | null = null;

function textures(): NonNullable<typeof TEX> {
  if (!TEX) {
    const faces = {} as Record<Face, THREE.Texture>;
    (['calm', 'sly', 'sleepy', 'gasp', 'oni', 'blank', 'sun', 'moon', 'ghost'] as Face[]).forEach(
      (f) => (faces[f] = maskTexture(f)),
    );
    TEX = { faces, arrow: arrowTexture(), crest: crestTexture() };
  }
  return TEX;
}

// one spirit (pooled)
class Half {
  group = new THREE.Group();
  body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  mask: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  arrow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  horns: THREE.Group;
  vel = new THREE.Vector3();
  spin = 0;

  constructor() {
    const t = textures();
    this.body = new THREE.Mesh(GEO.body, bodyMat('#3a1240', '#ff5fa8'));
    this.mask = new THREE.Mesh(GEO.mask, maskMat(t.faces.calm));
    this.arrow = new THREE.Mesh(
      GEO.arrow,
      new THREE.MeshBasicMaterial({ map: t.arrow, transparent: true, depthWrite: false }),
    );
    this.arrow.position.z = 1.12;
    this.horns = new THREE.Group();
    const hm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb070').multiplyScalar(1.8) });
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(GEO.horn, hm);
      h.position.set(s * 0.42, 0.62, 0.55);
      h.rotation.z = -s * 0.35;
      this.horns.add(h);
    }
    this.group.add(this.body, this.mask, this.arrow, this.horns);
  }

  setClip(n: THREE.Vector3 | null, side: number): void {
    for (const m of [this.body.material, this.mask.material]) {
      if (n) m.uniforms.uClip.value.set(n.x * side, n.y * side, n.z * side, 1);
      else m.uniforms.uClip.value.w = 0;
    }
  }

  set(op: number, dissolve: number, flash: number): void {
    for (const m of [this.body.material, this.mask.material]) {
      m.uniforms.uOpacity.value = op;
      m.uniforms.uDissolve.value = dissolve;
      m.uniforms.uFlash.value = flash;
    }
    this.arrow.material.opacity = op * (1 - dissolve * 1.5);
  }
}

export class SpiritView {
  root = new THREE.Group();
  a = new Half();
  b = new Half();
  tail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  noteId = -1;
  kind = '';
  cutT = -1;
  missT = -1;

  constructor() {
    this.tail = new THREE.Mesh(GEO.tail, tailMat('#ff5fa8'));
    this.ring = new THREE.Mesh(GEO.ring, ringMat());
    this.root.add(this.a.group, this.b.group, this.tail);
    this.root.visible = false;
    this.ring.visible = false;
  }

  assign(n: LiveNote, r: number): void {
    const st = KIND_STYLE[n.kind] ?? KIND_STYLE.wisp;
    const t = textures();
    this.noteId = n.id;
    this.kind = n.kind;
    this.cutT = -1;
    this.missT = -1;
    const face =
      n.kind === 'twin'
        ? n.pair !== undefined && n.pair > n.id
          ? 'sun'
          : 'moon'
        : st.faces[n.id % st.faces.length];
    for (const h of [this.a, this.b]) {
      h.body.material.uniforms.uCore.value.set(st.core);
      h.body.material.uniforms.uRim.value.set(st.rim);
      h.mask.material.uniforms.uMap.value = t.faces[face];
      h.arrow.visible = n.kind === 'arrow';
      h.arrow.rotation.z = n.dir ?? 0;
      h.horns.visible = n.kind === 'oni';
      h.setClip(null, 1);
      h.set(1, 0, 0);
      h.group.position.set(0, 0, 0);
      h.group.rotation.set(0, 0, 0);
    }
    this.b.group.visible = false;
    this.tail.visible = true;
    this.tail.material.uniforms.uCol.value.set(st.rim);
    this.tail.material.uniforms.uOpacity.value = 1;
    this.ring.material.uniforms.uColor.value.set(st.ring);
    this.root.scale.setScalar(r * (n.kind === 'oni' ? 1.18 : 1));
    this.root.visible = true;
  }

  release(): void {
    this.noteId = -1;
    this.root.visible = false;
    this.ring.visible = false;
  }

  /** Start the split along a stroke (angle in radians, y up). */
  split(angle: number, now: number): void {
    this.cutT = now;
    const n = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
    this.a.setClip(n, 1);
    this.b.setClip(n, -1);
    this.b.group.visible = true;
    this.a.vel.copy(n).multiplyScalar(2.2);
    this.b.vel.copy(n).multiplyScalar(-2.2);
    this.a.spin = (Math.random() * 2 + 1.5) * (Math.random() < 0.5 ? -1 : 1);
    this.b.spin = -this.a.spin;
    this.ring.visible = false;
  }
}

// sacred lantern
export class LanternView {
  root = new THREE.Group();
  noteId = -1;
  cutT = -1;
  private body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private halo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const v = i / 16;
      prof.push(new THREE.Vector2(0.18 + Math.sin(v * Math.PI) * 0.3, v * 1.0 - 0.5));
    }
    const geo = new THREE.LatheGeometry(prof, 28);
    const t = textures();
    this.body = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uMap: { value: t.crest },
          uBurn: { value: 0 },
          uOpacity: { value: 1 },
          uTime: common.uTime,
        },
        vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vOP; void main(){ vUv = uv; vOP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform float uBurn; uniform float uOpacity; uniform float uTime;
          varying vec2 vUv; varying vec3 vOP;
          ${NOISE}
          void main(){
            vec2 uv = vec2(fract(vUv.x * 2.0), vUv.y);
            vec3 c = texture2D(uMap, uv).rgb;
            c = c * c * vec3(2.6, 2.1, 1.5);
            float caps = step(0.44, abs(vOP.y));
            c = mix(c, vec3(0.04, 0.02, 0.02), caps);
            float n = vnoise3(vOP * 9.0);
            if (n < uBurn) discard;
            c += vec3(4.0, 1.2, 0.3) * smoothstep(uBurn + 0.1, uBurn, n) * step(0.001, uBurn);
            c *= 0.9 + 0.1 * sin(uTime * 7.0 + vOP.y * 3.0);
            gl_FragColor = vec4(c, uOpacity);
          }`,
      }),
    );
    this.halo = new THREE.Mesh(
      GEO.ring,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uOpacity: { value: 1 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform float uOpacity; varying vec2 vUv; void main(){ float d = length(vUv); float a = pow(max(1.0 - d, 0.0), 2.2) * uOpacity; gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * a * 1.4, 1.0); }`,
      }),
    );
    this.halo.scale.setScalar(1.9);
    this.halo.position.z = -0.3;
    this.root.add(this.halo, this.body);
    this.root.visible = false;
  }

  assign(n: LiveNote, r: number): void {
    this.noteId = n.id;
    this.cutT = -1;
    this.body.material.uniforms.uBurn.value = 0;
    this.body.material.uniforms.uOpacity.value = 1;
    this.halo.material.uniforms.uOpacity.value = 1;
    this.root.scale.setScalar(r * 1.25);
    this.root.visible = true;
  }

  update(now: number, op: number): void {
    const burn = this.cutT >= 0 ? Math.min(1, (now - this.cutT) / 0.6) : 0;
    this.body.material.uniforms.uBurn.value = burn;
    this.body.material.uniforms.uOpacity.value = op;
    this.halo.material.uniforms.uOpacity.value = op * (1 - burn);
    this.body.rotation.y = now * 0.6;
    this.root.rotation.z = Math.sin(now * 1.6 + this.noteId) * 0.12;
  }

  release(): void {
    this.noteId = -1;
    this.root.visible = false;
  }
}

// golden koi
export class KoiView {
  root = new THREE.Group();
  noteId = -1;
  cutT = -1;
  private mat: THREE.ShaderMaterial;

  constructor() {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const v = i / 20;
      const r = Math.sin(Math.pow(v, 0.8) * Math.PI) * 0.28 * (1 - v * 0.45);
      prof.push(new THREE.Vector2(Math.max(0.005, r), v * 1.6 - 0.8));
    }
    const body = new THREE.LatheGeometry(prof, 20);
    body.rotateZ(-Math.PI / 2); // nose to +x
    body.scale(1, 1, 0.75);
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(-0.35, 0.35, -0.6, 0.42);
    tailShape.quadraticCurveTo(-0.45, 0, -0.6, -0.42);
    tailShape.quadraticCurveTo(-0.35, -0.35, 0, 0);
    const tail = new THREE.ShapeGeometry(tailShape, 6);
    tail.translate(-0.72, 0, 0);
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(-0.2, 0.3, -0.45, 0.22);
    finShape.lineTo(-0.3, 0);
    const fin = new THREE.ShapeGeometry(finShape, 4);
    fin.translate(0.2, 0.2, 0);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: common.uTime, uFlash: { value: 0 }, uOpacity: { value: 1 } },
      transparent: true,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec3 vOP; varying vec3 vN; varying vec3 vWP;
        void main(){
          vec3 p = position;
          float k = clamp((0.6 - p.x) / 1.4, 0.0, 1.0);
          p.z += sin(p.x * 4.0 - uTime * 9.0) * 0.12 * k * k;
          vOP = position;
          vN = normalize(normalMatrix * normal);
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWP = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uFlash; uniform float uOpacity;
        varying vec3 vOP; varying vec3 vN; varying vec3 vWP;
        ${NOISE}
        void main(){
          vec3 n = normalize(vN);
          float fr = pow(1.0 - abs(n.z), 2.0);
          vec2 sc = vec2(vOP.x * 14.0, vOP.y * 16.0 + step(1.0, mod(vOP.x * 14.0, 2.0)) * 0.5);
          float scale = smoothstep(0.35, 0.5, length(fract(sc) - 0.5));
          vec3 gold = mix(vec3(1.0, 0.62, 0.12), vec3(1.0, 0.86, 0.45), scale);
          float shimmer = 0.5 + 0.5 * sin(uTime * 6.0 + vOP.x * 10.0);
          vec3 c = gold * (1.4 + shimmer * 0.6) + vec3(1.0, 0.95, 0.8) * fr * 2.5;
          c += vec3(1.0) * uFlash * 4.0;
          gl_FragColor = vec4(c, uOpacity);
        }`,
    });
    this.root.add(
      new THREE.Mesh(body, this.mat),
      new THREE.Mesh(tail, this.mat),
      new THREE.Mesh(fin, this.mat),
    );
    const fin2 = new THREE.Mesh(fin, this.mat);
    fin2.scale.y = -1;
    this.root.add(fin2);
    this.root.visible = false;
  }

  assign(n: LiveNote, r: number): void {
    this.noteId = n.id;
    this.cutT = -1;
    this.root.scale.set((n.dir ?? 1) * r * 3.2, r * 3.2, r * 3.2);
    this.mat.uniforms.uOpacity.value = 1;
    this.root.visible = true;
  }

  update(now: number): void {
    const k = this.cutT >= 0 ? Math.min(1, (now - this.cutT) / 0.5) : 0;
    this.mat.uniforms.uFlash.value = k > 0 ? 1 - k : 0;
    this.mat.uniforms.uOpacity.value = 1 - k;
    this.root.rotation.z = Math.sin(now * 3) * 0.12;
  }

  release(): void {
    this.noteId = -1;
    this.root.visible = false;
  }
}

/** Glowing thread between twins. */
export class ThreadView {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  a = -1;

  constructor() {
    this.mesh = new THREE.Mesh(
      GEO.thread,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: common.uTime, uOpacity: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform float uTime; uniform float uOpacity; varying vec2 vUv;
          void main(){ float a = smoothstep(0.5, 0.0, abs(vUv.y - 0.5)) * (0.6 + 0.4 * sin(vUv.x * 40.0 - uTime * 10.0)) * uOpacity;
            gl_FragColor = vec4(vec3(0.6, 0.85, 1.0) * a * 1.5, 1.0); }`,
      }),
    );
    this.mesh.visible = false;
  }
}
