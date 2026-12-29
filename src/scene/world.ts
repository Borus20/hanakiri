/**
 * The 3D world: assembles the grove, owns the camera, the palette (dusk -> deep night -> blossom
 * storm), adaptive quality, and the visual life of every spirit on screen.
 */
import * as THREE from 'three';
import type { Night } from '../game/chart';
import type { LiveNote } from '../game/session';
import {
  LanternStrings,
  makeFireflies,
  makeGate,
  makeGround,
  makeMountains,
  makePond,
  makeSky,
  makeStoneLantern,
  sky,
} from './env';
import { Bursts, PetalRain } from './petals';
import { Post } from './post';
import { common } from './shaders';
import { KoiView, LanternView, SpiritView, ThreadView, notePos, type Layout } from './spirits';
import { makeTree } from './tree';

export type Quality = 'high' | 'medium' | 'low';

interface Palette {
  top: string;
  mid: string;
  horizon: string;
  fog: string;
  moon: string;
  skyAmb: string;
  groundAmb: string;
}

const PALETTES: Palette[] = [
  // dusk
  {
    top: '#241a52',
    mid: '#8a4a88',
    horizon: '#ffb0a8',
    fog: '#6a4070',
    moon: '#ffd9ec',
    skyAmb: '#6a4a86',
    groundAmb: '#36203c',
  },
  // night
  {
    top: '#0b0820',
    mid: '#33205c',
    horizon: '#b8679c',
    fog: '#2c1b45',
    moon: '#d6c4ff',
    skyAmb: '#43306e',
    groundAmb: '#22142e',
  },
  // deep night
  {
    top: '#04040f',
    mid: '#18143a',
    horizon: '#7a4a9a',
    fog: '#1c1838',
    moon: '#bcd0ff',
    skyAmb: '#2e2a62',
    groundAmb: '#16102a',
  },
];

const STORM: Palette = {
  top: '#1e0830',
  mid: '#802a6a',
  horizon: '#ff9ec8',
  fog: '#4e1c4a',
  moon: '#ffd6ec',
  skyAmb: '#7a3a80',
  groundAmb: '#3a1438',
};

const REDUCED_MOTION =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const CAM_PLAY = { pos: new THREE.Vector3(0, 2.1, 8), look: new THREE.Vector3(0, 2.65, -10) };
const PLANE_Z = 2.5;

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);
  post: Post;
  layout: Layout;
  quality: Quality = 'high';
  private rain: PetalRain;
  private bursts: Bursts;
  private strings: LanternStrings;
  private fireflies: THREE.Points;
  private spirits: SpiritView[] = [];
  private lanterns: LanternView[] = [];
  private kois: KoiView[] = [];
  private threads: ThreadView[] = [];
  private byNote = new Map<number, SpiritView | LanternView | KoiView>();
  private mode: 'menu' | 'play' = 'menu';
  private camPos = new THREE.Vector3(0, 4, 14);
  private camLook = new THREE.Vector3(0, 6, -30);
  private shakeAmt = 0;
  private punch = 0;
  private flashAmt = 0;
  private hurtAmt = 0;
  private phase = 0.5;
  private phaseTarget = 0.5;
  private storm = 0;
  private stormTarget = 0;
  private clock = 0;
  private w = 1;
  private h = 1;
  private pal = {
    top: new THREE.Color(),
    mid: new THREE.Color(),
    horizon: new THREE.Color(),
    fog: new THREE.Color(),
    moon: new THREE.Color(),
    skyAmb: new THREE.Color(),
    groundAmb: new THREE.Color(),
  };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = true;
    this.renderer.setClearColor('#0a0616');
    this.post = new Post(this.renderer);

    const S = this.scene;
    S.add(makeSky());
    S.add(makeMountains());
    S.add(makeGround());
    S.add(makePond());

    const great = makeTree({ seed: 1111, height: 19, depth: 5, spread: 1.45, flowers: 16, puffScale: 2.1 });
    great.group.position.set(0, 0, -42); // its canopy reaches ~21 units forward: keep it clear of both gates
    S.add(great.group);
    great.group.updateMatrixWorld(true);
    const spawn = great.canopy
      .map((p) => p.clone().applyMatrix4(great.group.matrixWorld))
      .filter((p) => p.y > 6 && Math.abs(p.x) < 12);

    // side trees along the path
    const sideSpots: [number, number, number, number][] = [
      // kept clear of the torii's silhouette from the play camera, so the whole gate stays in view
      [-10.5, -7, 7, 21],
      [11, -9, 7.5, 22],
      [-13.5, -18, 9, 23],
      [14, -24, 9, 24],
      [-15, -31, 10, 25],
      [16, -37, 11, 26],
      [-20, -14, 9, 27],
      [21, -18, 10, 28],
    ];

    for (const [x, z, hgt, seed] of sideSpots) {
      const t = makeTree({ seed, height: hgt, depth: 4, spread: 1.25, flowers: 6, puffScale: hgt * 0.11 });
      t.group.position.set(x, 0, z);
      t.group.rotation.y = seed;
      S.add(t.group);
    }

    const gate = makeGate();
    gate.position.set(0, 0, -15);
    S.add(gate);
    const gate2 = makeGate(0.7);
    gate2.position.set(0, 0, -19.5);
    S.add(gate2);

    const lights: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      for (const s of [-1, 1]) {
        const l = makeStoneLantern();
        l.group.position.set(s * 2.6, 0, -2 - i * 7.5);
        S.add(l.group);
        lights.push(l.light.clone().add(l.group.position));
      }
    }
    lights.forEach((p, i) => common.uLanterns.value[i].copy(p));

    this.strings = new LanternStrings([
      { a: new THREE.Vector3(-7, 5.2, -6), b: new THREE.Vector3(7.5, 5.4, -7), n: 9, sag: 1.1 },
      { a: new THREE.Vector3(-9, 6.2, -19), b: new THREE.Vector3(10, 6.4, -20), n: 11, sag: 1.4 },
    ]);
    S.add(this.strings.group);

    this.fireflies = makeFireflies(160);
    S.add(this.fireflies);
    this.rain = new PetalRain(2600);
    S.add(this.rain.mesh);
    this.bursts = new Bursts(520);
    S.add(this.bursts.mesh);

    for (let i = 0; i < 28; i++) {
      const v = new SpiritView();
      this.spirits.push(v);
      S.add(v.root, v.ring);
    }
    for (let i = 0; i < 6; i++) {
      const l = new LanternView();
      this.lanterns.push(l);
      S.add(l.root);
    }
    for (let i = 0; i < 3; i++) {
      const k = new KoiView();
      this.kois.push(k);
      S.add(k.root);
    }
    for (let i = 0; i < 6; i++) {
      const t = new ThreadView();
      this.threads.push(t);
      S.add(t.mesh);
    }

    this.layout = {
      rangeX: 1,
      rangeY: 1,
      r: 0.25,
      planeZ: PLANE_Z,
      center: new THREE.Vector3(0, 2.4, PLANE_Z),
      spawn,
      gale: false,
    };
    this.applyPalette(true);
  }

  // sizing & quality
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    const portrait = h > w;
    this.camera.fov = portrait ? 64 : 50;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxPx = this.quality === 'high' ? 2.1e6 : this.quality === 'medium' ? 1.25e6 : 0.75e6;
    let dpr = Math.min(
      window.devicePixelRatio || 1,
      this.quality === 'high' ? 1.75 : this.quality === 'medium' ? 1.35 : 1,
    );
    if (w * h * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (w * h));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w * dpr, h * dpr);
    (this.fireflies.material as THREE.ShaderMaterial).uniforms.uPx.value = dpr * (h / 800);

    // Cutting area on the plane, in world units, leaving room for the HUD.
    const dist = CAM_PLAY.pos.z - PLANE_Z;
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist;
    const halfW = halfH * this.camera.aspect;
    const L = this.layout;
    L.rangeX = Math.min(halfW * (portrait ? 0.74 : 0.7), halfH * 1.45);
    L.rangeY = halfH * (portrait ? 0.5 : 0.56);
    const pxPerUnit = h / 2 / halfH;
    const targetPx = THREE.MathUtils.clamp(Math.min(w, h) * 0.072, 30, 56);
    L.r = targetPx / pxPerUnit;
    // centre of the cutting area: on the line of sight, slightly low (the HUD sits on top)
    const dir = CAM_PLAY.look.clone().sub(CAM_PLAY.pos).normalize();
    const k = (PLANE_Z - CAM_PLAY.pos.z) / dir.z;
    L.center.copy(CAM_PLAY.pos).addScaledVector(dir, k);
    L.center.y -= halfH * (portrait ? 0.02 : 0.05);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.post.settings = {
      bloom: q !== 'low',
      dof: q === 'high',
      msaa: q === 'high' ? 4 : q === 'medium' ? 2 : 0,
    };
    this.rain.setCount(q === 'high' ? 2600 : q === 'medium' ? 1500 : 700);
    this.resize(this.w, this.h);
  }

  /** Pixel radius of a spirit on screen (for hit testing). */
  pxRadius(): number {
    const dist = CAM_PLAY.pos.z - PLANE_Z;
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist;
    return (this.layout.r * this.h) / 2 / halfH;
  }

  private v = new THREE.Vector3();

  /** World -> CSS pixels. */
  project(p: THREE.Vector3): { x: number; y: number; behind: boolean } {
    this.v.copy(p).project(this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h, behind: this.v.z > 1 };
  }

  // mood
  setMode(m: 'menu' | 'play'): void {
    this.mode = m;
  }

  /** 0 = dusk, 1 = night, 2 = deep night. */
  setPhase(p: number): void {
    this.phaseTarget = THREE.MathUtils.clamp(p, 0, 2);
  }

  setStorm(on: boolean): void {
    this.stormTarget = on ? 1 : 0;
  }

  setGale(on: boolean): void {
    this.layout.gale = on;
  }

  shake(a: number): void {
    if (REDUCED_MOTION) return;
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  flash(a: number, color = '#ffd6ea'): void {
    if (REDUCED_MOTION) a *= 0.4;
    this.flashAmt = Math.max(this.flashAmt, a);
    this.post.final.uniforms.uFlashCol.value.set(color);
  }

  hurt(): void {
    this.hurtAmt = 1;
    this.shake(0.5);
  }

  kick(a: number): void {
    this.punch = Math.max(this.punch, a);
  }

  private applyPalette(snap = false): void {
    const i = Math.min(1, Math.floor(this.phase));
    const f = this.phase - i;
    const A = PALETTES[i];
    const B = PALETTES[Math.min(2, i + 1)];

    const set = (c: THREE.Color, a: string, b: string, s: string): void => {
      c.set(a)
        .lerp(new THREE.Color(b), f)
        .lerp(new THREE.Color(s), this.storm * 0.55);
    };

    const P = this.pal;
    set(P.top, A.top, B.top, STORM.top);
    set(P.mid, A.mid, B.mid, STORM.mid);
    set(P.horizon, A.horizon, B.horizon, STORM.horizon);
    set(P.fog, A.fog, B.fog, STORM.fog);
    set(P.moon, A.moon, B.moon, STORM.moon);
    set(P.skyAmb, A.skyAmb, B.skyAmb, STORM.skyAmb);
    set(P.groundAmb, A.groundAmb, B.groundAmb, STORM.groundAmb);
    sky.uTop.value.copy(P.top);
    sky.uMid.value.copy(P.mid);
    sky.uHorizon.value.copy(P.horizon);
    common.uFogCol.value.copy(P.fog);
    common.uMoonCol.value.copy(P.moon);
    common.uSkyAmb.value.copy(P.skyAmb);
    common.uGroundAmb.value.copy(P.groundAmb);
    common.uFever.value = this.storm;
    void snap;
  }

  // spirits
  private viewFor(n: LiveNote): SpiritView | LanternView | KoiView | null {
    const have = this.byNote.get(n.id);
    if (have) return have;
    let v: SpiritView | LanternView | KoiView | undefined;
    if (n.kind === 'lantern') v = this.lanterns.find((x) => x.noteId < 0);
    else if (n.kind === 'koi') v = this.kois.find((x) => x.noteId < 0);
    else v = this.spirits.find((x) => x.noteId < 0);
    if (!v) return null;
    v.assign(n, this.layout.r);
    this.byNote.set(n.id, v);
    return v;
  }

  private free(id: number): void {
    const v = this.byNote.get(id);
    if (v) v.release();
    this.byNote.delete(id);
  }

  clearSpirits(): void {
    for (const id of [...this.byNote.keys()]) this.free(id);
    this.threads.forEach((t) => (t.mesh.visible = false));
  }

  /** Called when a note is cut: split it and throw petals. */
  cutFx(n: LiveNote, angle: number, now: number, judge: string): void {
    const v = this.byNote.get(n.id);
    const at = notePos(n, now, this.night!, this.layout, new THREE.Vector3());
    const big = judge === 'perfect' || judge === 'golden';
    const cols =
      n.kind === 'koi'
        ? [new THREE.Color('#ffd060').multiplyScalar(3), new THREE.Color('#fff0b0').multiplyScalar(2.5)]
        : [
            new THREE.Color('#ff8ac0').multiplyScalar(big ? 1.6 : 1.1),
            new THREE.Color('#ffd6e8').multiplyScalar(big ? 1.3 : 0.95),
            new THREE.Color('#ff5fa8').multiplyScalar(1.2),
          ];
    const dir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
    this.bursts.emit(at, n.kind === 'koi' ? 60 : big ? 18 : 12, {
      speed: big ? 4 : 3,
      dir,
      colors: cols,
      ink: n.kind === 'koi' ? 0 : 0.18,
    });
    if (v instanceof SpiritView) {
      if (n.state === 'cracked') {
        // first hit on an oni: a flash, the mask cracks, it recoils
        v.a.set(1, 0.12, 1);
      } else {
        v.split(angle, now);
        v.a.arrow.visible = false;
        v.b.arrow.visible = false;
        v.b.horns.visible = false;
      }
    } else if (v instanceof KoiView) v.cutT = now;
    this.shake(big ? 0.12 : 0.06);
    this.kick(big ? 0.6 : 0.3);
  }

  lanternFx(n: LiveNote, now: number): void {
    const v = this.byNote.get(n.id);
    if (v instanceof LanternView) v.cutT = now;
    const at = notePos(n, now, this.night!, this.layout, new THREE.Vector3());
    this.bursts.emit(at, 30, {
      speed: 3,
      colors: [new THREE.Color('#ff7a30').multiplyScalar(3), new THREE.Color('#ffd080').multiplyScalar(2)],
      ink: 0.5,
    });
    this.hurt();
  }

  missFx(n: LiveNote): void {
    const v = this.byNote.get(n.id);
    if (v instanceof SpiritView) v.missT = this.clock;
    this.hurt();
  }

  night: Night | null = null;

  private syncSpirits(notes: LiveNote[], now: number, night: Night): void {
    const L = this.layout;
    const live = new Set<number>();
    const ap = night.approach;
    const pos = new THREE.Vector3();
    for (const n of notes) {
      const pre = n.kind === 'lantern' ? ap * 1.6 : n.kind === 'koi' ? (n.dur ?? 1) / 2 + 0.05 : ap;
      const endT = n.kind === 'koi' ? n.t + (n.dur ?? 1) / 2 + 0.6 : (n.t2 ?? n.t) + 1.0;
      if (now < n.t - pre || now > endT + 0.4) {
        if (this.byNote.has(n.id)) this.free(n.id);
        continue;
      }
      if (n.kind !== 'koi' && n.state === 'missed' && now > (n.t2 ?? n.t) + 0.8) {
        this.free(n.id);
        continue;
      }
      const v = this.viewFor(n);
      if (!v) continue;
      live.add(n.id);
      notePos(n, now, night, L, pos);
      if (v instanceof KoiView) {
        v.root.position.copy(pos);
        v.update(now);
        if (v.cutT < 0 && Math.random() < 0.3) {
          this.bursts.emit(pos, 1, {
            speed: 0.6,
            colors: [new THREE.Color('#ffd060').multiplyScalar(3)],
            up: 0.2,
          });
        }
        continue;
      }
      if (v instanceof LanternView) {
        v.root.position.copy(pos);
        const u = 1 - (n.t - now) / (ap * 1.6);
        const op = THREE.MathUtils.clamp(u * 4, 0, 1) * THREE.MathUtils.clamp(1 - (now - n.t) / 0.8, 0, 1);
        v.update(now, op);
        continue;
      }
      // spirits
      const u = 1 - (n.t - now) / ap;
      const fadeIn = THREE.MathUtils.clamp(u * 5, 0, 1);
      let op = fadeIn;
      if (n.kind === 'ghost' && !this.ghostSight) {
        if (u > 0.4 && u < 0.84)
          op *=
            THREE.MathUtils.clamp(1 - (u - 0.4) / 0.08, 0, 1) +
            THREE.MathUtils.clamp((u - 0.76) / 0.08, 0, 1);
      }
      if (v.cutT >= 0) {
        // split halves drift apart and dissolve
        const k = (now - v.cutT) / 0.75;
        if (k >= 1) {
          v.root.visible = false;
          continue;
        }
        const dt = now - v.cutT;
        // freeze where it was cut (the flight path keeps going toward the lens after the beat)
        notePos(n, v.cutT, night, L, pos);
        v.root.position.copy(pos);
        for (const hf of [v.a, v.b]) {
          hf.group.position.set(
            (hf.vel.x * dt * 0.9) / v.root.scale.x,
            (hf.vel.y * dt * 0.9 - 4 * dt * dt) / v.root.scale.x,
            0,
          );
          hf.group.rotation.z = hf.spin * dt;
          hf.set(1 - k * 0.3, Math.min(1, k * 1.15), Math.max(0, 1 - k * 4));
        }
        v.tail.material.uniforms.uOpacity.value = Math.max(0, 1 - k * 3);
        continue;
      }
      if (v.missT >= 0 || n.state === 'missed') {
        const k = THREE.MathUtils.clamp((now - (n.t2 ?? n.t)) / 0.6, 0, 1);
        v.root.position.copy(pos);
        v.root.position.y += k * k * 3;
        v.a.set((1 - k) * op, k * 0.8, 0);
        v.ring.visible = false;
        continue;
      }
      v.root.position.copy(pos);
      v.a.set(op, n.state === 'cracked' ? 0.18 : 0, 0);
      v.tail.material.uniforms.uOpacity.value = op;
      v.a.group.rotation.z = Math.sin(now * 2 + n.id) * 0.08;
      // timing ring
      const target = n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t;
      const span = n.state === 'cracked' && n.t2 !== undefined ? n.t2 - n.t : ap;
      const p = 1 - (target - now) / span;
      let ringOp =
        THREE.MathUtils.clamp((p - 0.22) * 4, 0, 1) * THREE.MathUtils.clamp(1 - (now - target) / 0.18, 0, 1);
      if (n.kind === 'ghost' && !this.ghostSight && u > 0.4 && u < 0.84) ringOp *= op;
      v.ring.visible = ringOp > 0.01;
      if (v.ring.visible) {
        const sc = THREE.MathUtils.lerp(3.4, 1.12, THREE.MathUtils.clamp(p, 0, 1.1)) * v.root.scale.x;
        v.ring.position.copy(pos);
        v.ring.position.z += 0.05;
        v.ring.scale.setScalar(sc);
        v.ring.material.uniforms.uOpacity.value = ringOp;
        v.ring.material.uniforms.uNear.value = THREE.MathUtils.clamp(1 - Math.abs(target - now) / 0.12, 0, 1);
        v.ring.material.uniforms.uScale.value = sc / v.root.scale.x;
      }
    }
    for (const id of [...this.byNote.keys()]) if (!live.has(id)) this.free(id);

    // twin threads
    let ti = 0;
    for (const n of notes) {
      if (n.kind !== 'twin' || n.pair === undefined || n.pair < n.id || n.state !== 'pending') continue;
      const u = 1 - (n.t - now) / ap;
      if (u < 0.3 || u > 1.05 || ti >= this.threads.length) continue;
      const m = notes.find((x) => x.id === n.pair);
      if (!m || m.state !== 'pending') continue;
      const a = notePos(n, now, night, L, new THREE.Vector3());
      const b = notePos(m, now, night, L, new THREE.Vector3());
      const t = this.threads[ti++];
      t.mesh.visible = true;
      t.mesh.position.copy(a).add(b).multiplyScalar(0.5);
      t.mesh.position.z -= 0.05;
      t.mesh.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      t.mesh.scale.set(a.distanceTo(b), L.r * 0.35, 1);
      t.mesh.material.uniforms.uOpacity.value = THREE.MathUtils.clamp((u - 0.3) * 4, 0, 1);
    }
    for (; ti < this.threads.length; ti++) this.threads[ti].mesh.visible = false;
  }

  ghostSight = false;

  // frame
  update(dt: number, game: { now: number; notes: LiveNote[]; night: Night } | null): void {
    this.clock += dt;
    common.uTime.value = this.clock;
    this.phase += (this.phaseTarget - this.phase) * Math.min(1, dt * 0.8);
    this.storm += (this.stormTarget - this.storm) * Math.min(1, dt * 2.5);
    this.applyPalette();
    common.uWind.value = 1 + this.storm * 2.5;

    // camera
    const t = this.clock;
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    if (this.mode === 'menu') {
      tp = new THREE.Vector3(
        Math.sin(t * 0.06) * 4.5,
        3.4 + Math.sin(t * 0.11) * 0.5,
        11 + Math.cos(t * 0.06) * 2,
      );
      tl = new THREE.Vector3(Math.sin(t * 0.05) * 2, 7.5, -30);
    } else {
      tp = CAM_PLAY.pos.clone();
      tp.x += Math.sin(t * 0.37) * 0.06;
      tp.y += Math.sin(t * 0.53) * 0.04;
      tl = CAM_PLAY.look.clone();
    }
    const k = 1 - Math.exp(-dt * (this.mode === 'menu' ? 0.9 : 2.2));
    this.camPos.lerp(tp, k);
    this.camLook.lerp(tl, k);
    this.camera.position.copy(this.camPos);
    if (this.shakeAmt > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt * 0.25;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt * 0.25;
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    this.camera.lookAt(this.camLook);
    const baseFov = this.h > this.w ? 64 : 50;
    this.punch *= Math.exp(-dt * 7);
    const fov = baseFov - this.punch * 1.2 + this.storm * 2;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.rain.update(dt, common.uWind.value, this.storm);
    this.bursts.update(dt);
    this.strings.update(t, common.uWind.value);
    if (game) {
      this.night = game.night;
      this.syncSpirits(game.notes, game.now, game.night);
    }

    // post
    this.flashAmt *= Math.exp(-dt * 6);
    this.hurtAmt *= Math.exp(-dt * 4);
    const F = this.post.final.uniforms;
    F.uTime.value = t;
    F.uFlash.value = this.flashAmt;
    F.uHurt.value = this.hurtAmt;
    F.uBloom.value = 0.6 + this.storm * 0.2;
    F.uSat.value = 1.05 + this.storm * 0.15;
    this.post.render(this.scene, this.camera, this.camPos.z - PLANE_Z);
  }
}
