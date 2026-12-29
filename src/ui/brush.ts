/**
 * The 2D brush layer over the 3D scene: the blade stroke (a tapered, glowing brush trail),
 * sparks and ink splashes. Drawn on its own canvas so it stays crisp and cheap.
 */
export interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

interface Splat {
  x: number;
  y: number;
  t: number;
  r: number;
  color: string;
  drops: { a: number; d: number; s: number }[];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

export class Brush {
  canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private trail: TrailPoint[] = [];
  private splats: Splat[] = [];
  private sparks: Spark[] = [];
  private dpr = 1;
  colors: [string, string, string] = ['#ff7eb6', '#fff4fa', '#ffd1e6'];
  private w = 1;
  private h = 1;
  private dirty = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  add(x: number, y: number, t: number): void {
    const last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(last.x - x, last.y - y) < 2) return;
    this.trail.push({ x, y, t });
    if (last) {
      const sp = Math.hypot(x - last.x, y - last.y) / Math.max(0.001, t - last.t);
      if (sp > 900 && Math.random() < 0.5) this.spark(x, y, 1, 0.4);
    }
  }

  lift(): void {
    // the stroke fades out by itself
  }

  spark(x: number, y: number, n: number, speed = 1, color?: string): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (60 + Math.random() * 260) * speed;
      const max = 0.35 + Math.random() * 0.4;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: max,
        max,
        color: color ?? this.colors[2],
      });
    }
    if (this.sparks.length > 260) this.sparks.splice(0, this.sparks.length - 260);
  }

  splat(x: number, y: number, r: number, color: string, now: number): void {
    const drops = Array.from({ length: 9 }, () => ({
      a: Math.random() * Math.PI * 2,
      d: 0.6 + Math.random() * 1.2,
      s: 0.04 + Math.random() * 0.1,
    }));
    this.splats.push({ x, y, t: now, r, color, drops });
    if (this.splats.length > 24) this.splats.shift();
  }

  /** Slash line across a cut spirit (a quick bright stroke). */
  slash(x: number, y: number, angle: number, len: number, now: number): void {
    const dx = Math.cos(angle) * len;
    const dy = -Math.sin(angle) * len;
    this.trail.push({ x: x - dx, y: y - dy, t: now - 0.03 }, { x: x + dx, y: y + dy, t: now });
  }

  update(now: number, dt: number): void {
    const g = this.g;
    const life = 0.16;
    this.trail = this.trail.filter((p) => now - p.t < life);
    this.splats = this.splats.filter((s) => now - s.t < 0.5);
    for (const s of this.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 380 * dt;
      s.vx *= 0.96;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    if (!this.trail.length && !this.splats.length && !this.sparks.length) {
      if (this.dirty) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.dirty = false;
      }
      return;
    }
    this.dirty = true;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);

    // ink splashes (normal blending)
    for (const s of this.splats) {
      // a quick sumi spatter around the cut; no central disc so the spirit stays readable
      const k = (now - s.t) / 0.5;
      g.globalAlpha = (1 - k) * (1 - k) * 0.5;
      g.fillStyle = s.color;
      const grow = 0.8 + Math.min(1, k * 5) * 0.5;
      for (const d of s.drops) {
        g.beginPath();
        g.arc(
          s.x + Math.cos(d.a) * s.r * d.d * grow,
          s.y + Math.sin(d.a) * s.r * d.d * grow + k * 10,
          s.r * d.s,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
    g.globalAlpha = 1;

    // blade stroke: glow, body, white core — tapered by age
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const pts = this.trail;

    const layers: [number, string, number][] = [
      [26, this.colors[0], 0.18],
      [12, this.colors[0], 0.55],
      [4.5, this.colors[1], 1],
    ];

    for (const [w, col, a] of layers) {
      g.strokeStyle = col;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const age = 1 - (now - p1.t) / life;
        if (age <= 0) continue;
        g.globalAlpha = a * age;
        g.lineWidth = w * (0.25 + age * 0.75);
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
      }
    }
    for (const s of this.sparks) {
      const k = s.life / s.max;
      g.globalAlpha = k;
      g.fillStyle = s.color;
      g.beginPath();
      g.arc(s.x, s.y, 1 + k * 2.4, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
}
