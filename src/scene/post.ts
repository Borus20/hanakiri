/**
 * Post-processing: HDR scene -> bloom (dual-filter down/up chain) -> depth of field (half res,
 * CoC-weighted) -> final grade (ACES, colour grade, chromatic aberration, vignette, grain, flashes).
 * Written by hand so every step can be guarded against NaN/inf and turned off on weak devices.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SAFE = /* glsl */ `
vec3 safe(vec3 c){
  // NaN fails every comparison, inf fails the upper bound: both become black.
  if (!(c.r < 65000.0 && c.g < 65000.0 && c.b < 65000.0 && c.r > -1.0 && c.g > -1.0 && c.b > -1.0)) return vec3(0.0);
  return clamp(c, vec3(0.0), vec3(64.0));
}`;

function pass(frag: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
}

export interface PostSettings {
  bloom: boolean;
  dof: boolean;
  msaa: number;
}

export class Post {
  private renderer: THREE.WebGLRenderer;
  private quad: THREE.Mesh;
  private ortho = new THREE.Camera();
  private sceneRT!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private dofRT!: THREE.WebGLRenderTarget;
  private bright: THREE.ShaderMaterial;
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private dof: THREE.ShaderMaterial;
  final: THREE.ShaderMaterial;
  settings: PostSettings = { bloom: true, dof: true, msaa: 4 };
  private w = 1;
  private h = 1;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.bright = pass(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold;
      varying vec2 vUv;
      ${SAFE}
      void main(){
        vec3 c = vec3(0.0);
        c += safe(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
        c += safe(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb);
        c += safe(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb);
        c += safe(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        float k = max(l - uThreshold, 0.0) / max(l, 1e-4);
        gl_FragColor = vec4(min(c * k, vec3(24.0)), 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 } },
    );
    this.down = pass(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
        c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
    );
    this.up = pass(
      /* glsl */ `
      uniform sampler2D tSrc; uniform sampler2D tPrev; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
      void main(){
        vec3 c = vec3(0.0);
        c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb * 2.0;
        c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, 0.0)).rgb * 2.0;
        c += texture2D(tSrc, vUv + uTexel * vec2(0.0, -1.0)).rgb * 2.0;
        c += texture2D(tSrc, vUv + uTexel * vec2(0.0,  1.0)).rgb * 2.0;
        c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
        c /= 12.0;
        gl_FragColor = vec4(c + texture2D(tPrev, vUv).rgb * uMix, 1.0);
      }`,
      {
        tSrc: { value: null },
        tPrev: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uMix: { value: 1 },
      },
    );
    const DEPTH = /* glsl */ `
      uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform float uFocus; uniform float uAperture;
      float linDepth(vec2 uv){
        float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
      }
      float coc(vec2 uv){
        float d = linDepth(uv);
        float c = abs(1.0 / uFocus - 1.0 / max(d, 0.05)) * uAperture;
        return clamp(c, 0.0, 1.0);
      }`;
    this.dof = pass(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uRadius;
      varying vec2 vUv;
      ${DEPTH}
      ${SAFE}
      void main(){
        float c0 = coc(vUv);
        vec3 acc = safe(texture2D(tSrc, vUv).rgb);
        float wsum = 1.0;
        const float GA = 2.39996323;
        for (int i = 1; i < 14; i++){
          float fi = float(i);
          float r = sqrt(fi / 13.0) * uRadius * c0;
          vec2 o = vec2(cos(fi * GA), sin(fi * GA)) * r * uTexel;
          vec2 uv = vUv + o;
          float cs = coc(uv);
          float w = smoothstep(0.0, 0.3, cs) + 0.05;
          acc += safe(texture2D(tSrc, uv).rgb) * w;
          wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, c0);
      }`,
      {
        tSrc: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uRadius: { value: 9 },
        uNear: { value: 0.1 },
        uFar: { value: 1000 },
        uFocus: { value: 5.5 },
        uAperture: { value: 3.2 },
      },
    );
    this.final = pass(
      /* glsl */ `
      uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tDof;
      uniform float uBloom; uniform float uUseBloom; uniform float uUseDof;
      uniform float uExposure; uniform float uTime; uniform vec2 uRes;
      uniform float uFlash; uniform vec3 uFlashCol; uniform float uHurt; uniform float uVignette; uniform float uAberration; uniform float uSat;
      varying vec2 vUv;
      ${SAFE}
      vec3 aces(vec3 x){ const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec2 cen = vUv - 0.5;
        float r2 = dot(cen, cen);
        vec2 ab = cen * r2 * uAberration;
        vec3 col;
        col.r = texture2D(tScene, vUv + ab).r;
        col.g = texture2D(tScene, vUv).g;
        col.b = texture2D(tScene, vUv - ab).b;
        col = safe(col);
        if (uUseDof > 0.5) {
          vec4 d = texture2D(tDof, vUv);
          col = mix(col, safe(d.rgb), smoothstep(0.05, 0.4, d.a));
        }
        if (uUseBloom > 0.5) col += safe(texture2D(tBloom, vUv).rgb) * uBloom;
        col *= uExposure;
        col = mix(col, uFlashCol * 2.0, uFlash * 0.6);
        col = aces(col);
        // grade: violet shadows, warm pink highlights
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, uSat);
        col += vec3(0.035, 0.0, 0.06) * (1.0 - l) * (1.0 - l);
        col *= mix(vec3(1.0), vec3(1.04, 0.98, 1.0), l);
        // vignette
        float v = smoothstep(0.85, 0.2, length(cen * vec2(uRes.x / uRes.y, 1.0) * 0.9));
        col *= mix(1.0 - uVignette, 1.0, v);
        col = mix(col, vec3(0.45, 0.0, 0.1), uHurt * smoothstep(0.2, 1.0, 1.0 - v) * 0.55);
        col = clamp(col, 0.0, 1.0);
        col = toSRGB(col);
        col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.025;
        gl_FragColor = vec4(col, 1.0);
      }`,
      {
        tScene: { value: null },
        tBloom: { value: null },
        tDof: { value: null },
        uBloom: { value: 0.6 },
        uUseBloom: { value: 1 },
        uUseDof: { value: 1 },
        uExposure: { value: 1.0 },
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uFlash: { value: 0 },
        uFlashCol: { value: new THREE.Color('#ffd6ea') },
        uHurt: { value: 0 },
        uVignette: { value: 0.45 },
        uAberration: { value: 0.012 },
        uSat: { value: 1.05 },
      },
    );
  }

  setSize(w: number, h: number): void {
    this.w = Math.max(2, Math.floor(w));
    this.h = Math.max(2, Math.floor(h));
    this.sceneRT?.dispose();
    this.mips.forEach((m) => m.dispose());
    this.ups.forEach((m) => m.dispose());
    this.dofRT?.dispose();
    const depth = new THREE.DepthTexture(this.w, this.h);
    depth.type = THREE.UnsignedIntType;
    this.sceneRT = new THREE.WebGLRenderTarget(this.w, this.h, {
      type: THREE.HalfFloatType,
      samples: this.settings.msaa,
      depthTexture: depth,
      depthBuffer: true,
    });

    const opt = {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    };

    this.mips = [];
    this.ups = [];
    let mw = this.w >> 1;
    let mh = this.h >> 1;
    for (let i = 0; i < 5; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, mw), Math.max(2, mh), opt));
      this.ups.push(new THREE.WebGLRenderTarget(Math.max(2, mw), Math.max(2, mh), opt));
      mw >>= 1;
      mh >>= 1;
    }
    this.dofRT = new THREE.WebGLRenderTarget(Math.max(2, this.w >> 1), Math.max(2, this.h >> 1), opt);
    this.final.uniforms.uRes.value.set(this.w, this.h);
  }

  private blit(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.ortho);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number): void {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    const s = this.settings;
    if (s.bloom) {
      this.bright.uniforms.tSrc.value = this.sceneRT.texture;
      this.bright.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
      this.blit(this.bright, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) {
        const src = this.mips[i - 1];
        this.down.uniforms.tSrc.value = src.texture;
        this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this.blit(this.down, this.mips[i]);
      }
      // upsample: ups[i] = up(prev) + mips[i]
      let prev = this.mips[this.mips.length - 1];
      for (let i = this.mips.length - 2; i >= 0; i--) {
        this.up.uniforms.tSrc.value = prev.texture;
        this.up.uniforms.tPrev.value = this.mips[i].texture;
        this.up.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
        this.up.uniforms.uMix.value = 1;
        this.blit(this.up, this.ups[i]);
        prev = this.ups[i];
      }
      this.final.uniforms.tBloom.value = this.ups[0].texture;
    }
    if (s.dof) {
      this.dof.uniforms.tSrc.value = this.sceneRT.texture;
      this.dof.uniforms.tDepth.value = this.sceneRT.depthTexture;
      this.dof.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
      this.dof.uniforms.uNear.value = camera.near;
      this.dof.uniforms.uFar.value = camera.far;
      this.dof.uniforms.uFocus.value = focus;
      this.dof.uniforms.uRadius.value = 10 * (this.h / 900);
      this.blit(this.dof, this.dofRT);
      this.final.uniforms.tDof.value = this.dofRT.texture;
    }
    this.final.uniforms.tScene.value = this.sceneRT.texture;
    this.final.uniforms.uUseBloom.value = s.bloom ? 1 : 0;
    this.final.uniforms.uUseDof.value = s.dof ? 1 : 0;
    this.blit(this.final, null);
  }
}
