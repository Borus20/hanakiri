/**
 * Shared GLSL and uniforms. The whole scene uses its own stylized lighting instead of three.js lights:
 * one moon (key light), a two-colour sky/ground ambient, warm lantern glows and height fog.
 * Every material references the same uniform objects, so palette changes are a single write.
 */
import * as THREE from 'three';

export const common = {
  uTime: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(0.35, 0.55, -0.75).normalize() },
  uMoonCol: { value: new THREE.Color('#c9b8ff') },
  uSkyAmb: { value: new THREE.Color('#5a3f8a') },
  uGroundAmb: { value: new THREE.Color('#3a2040') },
  uFogCol: { value: new THREE.Color('#5d3a73') },
  uFogNear: { value: 26 },
  uFogFar: { value: 190 },
  uLanterns: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -100, 0)) },
  uLanternCol: { value: new THREE.Color('#ffb070') },
  uWind: { value: 1 },
  uFever: { value: 0 },
};

export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), u.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), u.x), u.y);
}
float vnoise3(vec3 p){
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash31(i), hash31(i+vec3(1,0,0)), u.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), u.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z);
}
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise3(p); p = p * 2.07 + 11.3; a *= 0.5; } return s; }
`;

export const LIGHT_UNIFORMS = /* glsl */ `
uniform float uTime;
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uFogCol;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uLanterns[8];
uniform vec3 uLanternCol;
uniform float uWind;
uniform float uFever;
`;

/** Stylized lighting: wrapped moon light, hemisphere ambient, lantern glow, rim. */
export const LIGHT_FN = /* glsl */ `
vec3 lanternGlow(vec3 wp){
  vec3 s = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec3 d = uLanterns[i] - wp;
    float l2 = dot(d, d);
    s += uLanternCol * (1.6 / (1.0 + l2 * 0.9));
  }
  return s;
}
vec3 shade(vec3 albedo, vec3 n, vec3 wp, vec3 viewDir, float wrap, float rimAmt, vec3 rimCol){
  float nd = dot(n, uMoonDir);
  float diff = clamp((nd + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
  float rim = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0) * rimAmt;
  vec3 c = albedo * (amb * 0.9 + uMoonCol * diff * 0.85 + lanternGlow(wp));
  c += rimCol * rim;
  return c;
}
vec3 applyFog(vec3 c, float dist, float h){
  float f = smoothstep(uFogNear, uFogFar, dist);
  f = max(f, (1.0 - smoothstep(0.0, 2.5, h)) * smoothstep(10.0, 70.0, dist) * 0.35);
  return mix(c, uFogCol, clamp(f, 0.0, 1.0));
}
`;

/** A lit material in our lighting model. Supports instancing and an optional wind sway. */
export function litMaterial(opts: {
  color: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveAmt?: number;
  wrap?: number;
  rim?: number;
  rimColor?: THREE.ColorRepresentation;
  sway?: number;
  bark?: boolean;
  vertexColors?: boolean;
  side?: THREE.Side;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: opts.side ?? THREE.FrontSide,
    vertexColors: Boolean(opts.vertexColors),
    uniforms: {
      ...common,
      uColor: { value: new THREE.Color(opts.color) },
      uEmissive: { value: new THREE.Color(opts.emissive ?? '#000000') },
      uEmissiveAmt: { value: opts.emissiveAmt ?? 0 },
      uWrap: { value: opts.wrap ?? 0.3 },
      uRim: { value: opts.rim ?? 0.3 },
      uRimCol: { value: new THREE.Color(opts.rimColor ?? '#ff9ad0') },
      uSway: { value: opts.sway ?? 0 },
    },
    defines: { BARK: opts.bark ? 1 : 0 },
    vertexShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform float uSway;
      varying vec3 vN;
      varying vec3 vWP;
      varying vec3 vOP;
      #ifdef USE_COLOR
      varying vec3 vCol;
      #endif
      void main(){
        vec3 p = position;
        vec4 wp = vec4(p, 1.0);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        if (uSway > 0.0) {
          float h = max(0.0, wp.y - 1.0);
          float s = sin(uTime * 0.9 + wp.x * 0.15 + wp.z * 0.1) * 0.5 + sin(uTime * 1.7 + wp.x * 0.3) * 0.25;
          wp.x += s * h * h * 0.0025 * uSway * uWind;
          wp.z += s * h * h * 0.0012 * uSway * uWind;
        }
        vec3 n = normal;
        #ifdef USE_INSTANCING
        n = mat3(instanceMatrix) * n;
        #endif
        vN = normalize(mat3(modelMatrix) * n);
        vWP = wp.xyz;
        vOP = position;
        #ifdef USE_COLOR
        vCol = color;
        #endif
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_UNIFORMS}
      uniform vec3 uColor;
      uniform vec3 uEmissive;
      uniform float uEmissiveAmt;
      uniform float uWrap;
      uniform float uRim;
      uniform vec3 uRimCol;
      varying vec3 vN;
      varying vec3 vWP;
      varying vec3 vOP;
      #ifdef USE_COLOR
      varying vec3 vCol;
      #endif
      ${NOISE}
      ${LIGHT_FN}
      void main(){
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        vec3 V = normalize(cameraPosition - vWP);
        vec3 albedo = uColor;
        #ifdef USE_COLOR
        albedo *= vCol;
        #endif
        #if BARK
        float lent = smoothstep(0.55, 0.8, vnoise(vec2(vOP.y * 9.0, atan(vOP.x, vOP.z) * 2.0)));
        float grain = fbm(vec2(atan(vOP.x, vOP.z) * 3.0, vOP.y * 1.5));
        albedo *= 0.7 + grain * 0.5;
        albedo = mix(albedo, albedo * 0.45, lent);
        #endif
        vec3 c = shade(albedo, n, vWP, V, uWrap, uRim, uRimCol);
        c += uEmissive * uEmissiveAmt;
        c = applyFog(c, length(cameraPosition - vWP), vWP.y);
        gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
      }`,
  });
}
