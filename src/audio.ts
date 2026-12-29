/**
 * Procedural sound for HANAKIRI. No audio files: every instrument (koto, shakuhachi, sho pad, taiko,
 * wind chimes, crickets) is synthesized with WebAudio. The title theme "Moon over the Grove" is an
 * original piece written as note data below. Night music is generated from each night's seed
 * (src/game/chart.ts) and the melody is played by the player's own cuts.
 */
import type { Night } from './game/chart';

const _ = 0;
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** Title: "Moon over the Grove", D yo scale, 72 bpm. One eighth note per entry, 0 = rest. */
const MENU = {
  bpm: 72,
  // D yo: D E G A B
  chords: [
    [50, 57, 62, 64],
    [47, 54, 59, 62],
    [43, 50, 55, 57],
    [45, 52, 57, 59],
    [50, 57, 62, 64],
    [52, 59, 64, 66],
    [43, 50, 55, 59],
    [45, 52, 55, 57],
  ],
  bass: [38, 35, 31, 33, 38, 40, 31, 33],
  melody: [
    74,
    _,
    76,
    _,
    79,
    _,
    _,
    _,
    81,
    _,
    79,
    76,
    _,
    _,
    74,
    _,
    71,
    _,
    _,
    74,
    _,
    _,
    76,
    _,
    74,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    79,
    _,
    81,
    _,
    83,
    _,
    _,
    81,
    79,
    _,
    76,
    _,
    _,
    _,
    _,
    _,
    81,
    _,
    79,
    _,
    76,
    _,
    74,
    _,
    76,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    74,
    _,
    76,
    _,
    79,
    _,
    _,
    _,
    81,
    _,
    83,
    86,
    _,
    _,
    83,
    _,
    88,
    _,
    _,
    86,
    _,
    _,
    83,
    _,
    81,
    _,
    _,
    _,
    79,
    _,
    _,
    _,
    79,
    _,
    76,
    _,
    74,
    _,
    71,
    _,
    74,
    _,
    _,
    76,
    _,
    _,
    79,
    _,
    76,
    _,
    _,
    _,
    74,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
    _,
  ],
  arp: [0, 2, 1, 3, 2, 1, 3, 2],
};

class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private reverb!: ConvolverNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;

  private ambTimer = 0;
  private wind: GainNode | null = null;
  soundOn = true;
  musicOn = true;

  // music state
  private mode: 'menu' | 'night' | 'none' = 'none';
  private night: Night | null = null;
  private nightT0 = 0;
  private menuStep = 0;
  private nextTime = 0;
  private nightStep = 0;
  fever = false;

  // fallback clock when WebAudio isn't available
  private perfBase = performance.now() / 1000;
  private perfPausedAt = 0;
  private perfPaused = false;

  unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.soundOn ? 0.85 : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      this.master.connect(comp).connect(ctx.destination);
      this.sfxBus = this.gain(1, this.master);
      this.musicBus = this.gain(this.musicOn ? 0.85 : 0, this.master);
      this.ambBus = this.gain(0.7, this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.impulse(3.6);
      this.wet = this.gain(0.42, this.master);
      this.reverb.connect(this.wet);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      window.setInterval(() => this.schedule(), 25);
      this.startAmbience();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get ready(): boolean {
    return Boolean(this.ctx);
  }

  /** Seconds on the audio clock, minus output latency, so visuals line up with what is heard. */
  time(): number {
    if (this.ctx) return this.ctx.currentTime - this.latency();
    return (this.perfPaused ? this.perfPausedAt : performance.now() / 1000) - this.perfBase;
  }

  private latency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number };
    const l = (c.outputLatency ?? 0) + (c.baseLatency ?? 0);
    return Number.isFinite(l) ? Math.min(0.3, l) : 0;
  }

  pause(): void {
    if (this.ctx) void this.ctx.suspend();
    else if (!this.perfPaused) {
      this.perfPaused = true;
      this.perfPausedAt = performance.now() / 1000;
    }
  }

  resume(): void {
    if (this.ctx) void this.ctx.resume();
    else if (this.perfPaused) {
      this.perfBase += performance.now() / 1000 - this.perfPausedAt;
      this.perfPaused = false;
    }
  }

  setSound(on: boolean): void {
    this.soundOn = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.05);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.2);
  }

  duck(seconds: number, to = 0.25): void {
    if (!this.ctx || !this.musicOn) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(to * 0.85, t, 0.03);
    this.musicBus.gain.setTargetAtTime(0.85, t + seconds, 0.5);
  }

  private gain(v: number, to: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  // music control
  playMenu(): void {
    if (this.mode === 'menu') return;
    this.mode = 'menu';
    this.night = null;
    this.menuStep = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.15;
  }

  stopMusic(): void {
    this.mode = 'none';
    this.night = null;
  }

  /**
   * Start a night's backing track. Returns the game-clock time (see time()) at which the night's
   * t = 0 happens; spirits are timed from it.
   */
  playNight(n: Night, lead = 0.35): number {
    this.mode = 'night';
    this.night = n;
    this.nightStep = 0;
    this.fever = false;
    if (this.ctx) {
      this.nightT0 = this.ctx.currentTime + lead;
      this.nextTime = this.nightT0;
      return this.nightT0 - this.latency();
    }
    return this.time() + lead;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.mode === 'menu') {
      if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
      const eighth = 60 / MENU.bpm / 2;
      while (this.nextTime < ctx.currentTime + 0.2) {
        this.menuEighth(this.menuStep, this.nextTime, eighth);
        this.menuStep++;
        this.nextTime += eighth;
      }
    } else if (this.mode === 'night' && this.night) {
      const n = this.night;
      const sixteenth = n.beat / 4;
      const total = (4 + 64) * 4 + 8; // count-in + night + a short tail
      while (this.nextTime < ctx.currentTime + 0.2 && this.nightStep < total) {
        this.nightSixteenth(n, this.nightStep, this.nextTime, sixteenth);
        this.nightStep++;
        this.nextTime += sixteenth;
      }
    }
  }

  private menuEighth(step: number, t: number, e: number): void {
    const bar = Math.floor(step / 8) % MENU.chords.length;
    const s = step % 8;
    const chord = MENU.chords[bar];
    if (s === 0) {
      this.pad(chord, t, e * 8, 0.05);
      this.bassPluck(MENU.bass[bar], t, 0.12);
    }
    if (s === 4) this.bassPluck(MENU.bass[bar] + 7, t, 0.06);
    this.koto(chord[MENU.arp[s]] + 12, t, 0.035, 1.2, true);
    const m = MENU.melody[step % MENU.melody.length];
    if (m) this.shakuhachi(m, t, e * 2.6, 0.07);
    if (s === 0 && bar % 2 === 0) this.taiko(t, 0.18);
    if (step % 64 === 60) this.chime(t + e * 0.5, 0.03);
  }

  private nightSixteenth(n: Night, step: number, t: number, sx: number): void {
    const beatIdx = Math.floor(step / 4);
    const s16 = step % 4;
    const countIn = 4;
    if (beatIdx < countIn) {
      // Count-in: wood clappers on each beat, the last one higher.
      if (s16 === 0) this.clack(t, beatIdx === countIn - 1 ? 1.4 : 1);
      return;
    }
    const b = beatIdx - countIn;
    if (b >= 64) {
      if (b === 64 && s16 === 0) {
        this.taiko(t, 0.3);
        this.pad(n.chords[0], t, n.beat * 4, 0.04);
      }
      return;
    }
    const bar = Math.floor(b / 4) % n.chords.length;
    const inBar = b % 4;
    const chord = n.chords[bar];
    const d = n.drums;
    if (inBar === 0 && s16 === 0) this.pad(chord, t, n.beat * 4, 0.045);
    if (s16 === 0 && (inBar === 0 || inBar === 2)) this.bassPluck(n.bass[bar], t, 0.13);
    if (s16 === 2 && inBar === 3 && d >= 1) this.bassPluck(n.bass[bar] + 7, t, 0.07);
    // taiko: big drum on 1 (and 3 when busier), rim "ka" on offbeats, small drum ticks at the top
    if (s16 === 0 && inBar === 0) this.taiko(t, 0.26);
    if (s16 === 0 && inBar === 2 && d >= 1) this.taiko(t, 0.17);
    if (s16 === 2 && d >= 2) this.rim(t, 0.05);
    if (d >= 3 && s16 % 2 === 1) this.tick(t, 0.025);
    if (s16 === 0 && inBar === 3 && bar % 4 === 3) this.taikoRoll(t, n.beat, 0.12);
    // quiet koto arpeggio keeps the pulse under the player's melody
    if (s16 % 2 === 0) {
      const idx = ((b * 2 + s16 / 2) % 4) as 0 | 1 | 2 | 3;
      this.koto(chord[idx] + (d >= 2 ? 12 : 0), t, 0.022, 0.8, false);
    }
    if (this.fever && s16 % 2 === 1) this.koto(chord[(step >> 1) % 4] + 24, t, 0.025, 0.5, false);
    if (this.fever && s16 === 0) this.tick(t, 0.03);
    void sx;
  }

  // instruments
  /** Plucked koto string: bright attack, quick filter fall, a tiny pitch sag. */
  koto(m: number, t: number, level: number, decay = 1.6, toMusic = false, bus?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = bus ?? (toMusic ? this.musicBus : this.musicBus);
    const f = mtof(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(level * 0.35, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(12000, f * 9), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.6), t + decay * 0.6);
    lp.Q.value = 1.5;
    lp.connect(g);
    g.connect(out);
    g.connect(this.reverb);
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(f * 1.006, t);
    o1.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 2.003;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.5, t);
    g2.gain.exponentialRampToValueAtTime(0.01, t + decay * 0.4);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    o1.start(t);
    o2.start(t);
    o1.stop(t + decay + 0.05);
    o2.stop(t + decay + 0.05);
  }

  /** Breathy bamboo flute: slow attack, delayed vibrato, a breath of noise. */
  private shakuhachi(m: number, t: number, dur: number, level: number): void {
    const ctx = this.ctx!;
    const f = mtof(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.12);
    g.gain.setValueAtTime(level, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.25);
    g.connect(this.musicBus);
    g.connect(this.reverb);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
    lfo.connect(lg).connect(o.frequency);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o.connect(g);
    o2.connect(g2).connect(g);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(level * 0.5, t);
    ng.gain.exponentialRampToValueAtTime(level * 0.08, t + 0.15);
    ng.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(bp).connect(ng).connect(g);
    for (const x of [o, lfo, o2]) {
      x.start(t);
      x.stop(t + dur + 0.3);
    }
    n.start(t, Math.random());
    n.stop(t + dur + 0.3);
  }

  /** Sho-like pad: soft cluster of triangles with a slow swell. */
  private pad(notes: number[], t: number, dur: number, level: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + Math.min(1.2, dur * 0.4));
    g.gain.setValueAtTime(level, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverb);
    for (const m of notes) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = mtof(m + 12);
        o.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = 1 / notes.length / 2;
        o.connect(og).connect(lp);
        o.start(t);
        o.stop(t + dur + 1);
      }
    }
  }

  private bassPluck(m: number, t: number, level: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = mtof(m);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = mtof(m - 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g);
    o2.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o2.start(t);
    o.stop(t + 1);
    o2.stop(t + 1);
  }

  private taiko(t: number, level: number, bus?: AudioNode): void {
    const ctx = this.ctx!;
    const out = bus ?? this.musicBus;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(g);
    g.connect(out);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 0.75);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(level * 0.7, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    n.connect(lp).connect(ng).connect(out);
    n.start(t, Math.random());
    n.stop(t + 0.15);
  }

  private taikoRoll(t: number, beat: number, level: number): void {
    for (let i = 0; i < 4; i++) this.taiko(t + (i * beat) / 4, level * (0.6 + i * 0.15));
  }

  private rim(t: number, level: number): void {
    this.noiseHit(t, 2600, 6, level, 0.05, this.musicBus);
  }

  private tick(t: number, level: number): void {
    this.noiseHit(t, 5200, 4, level, 0.03, this.musicBus);
  }

  /** Hyoshigi wood clappers. */
  private clack(t: number, pitch = 1, bus?: AudioNode): void {
    const ctx = this.ctx!;
    const out = bus ?? this.musicBus;
    for (const f of [1850 * pitch, 2700 * pitch]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g);
      g.connect(out);
      g.connect(this.reverb);
      o.start(t);
      o.stop(t + 0.08);
    }
    this.noiseHit(t, 3000, 3, 0.06, 0.02, out);
  }

  private noiseHit(t: number, freq: number, q: number, level: number, dur: number, out: AudioNode): void {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    n.connect(bp).connect(g).connect(out);
    n.start(t, Math.random() * 1.5);
    n.stop(t + dur + 0.02);
  }

  /** Small temple bell / wind chime: inharmonic sine partials. */
  chime(t: number, level: number, base = 1760, bus?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = bus ?? this.musicBus;
    [1, 2.76, 5.4].forEach((k, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * k;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level / (i + 1), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2 / (i + 1));
      o.connect(g);
      g.connect(out);
      g.connect(this.reverb);
      o.start(t);
      o.stop(t + 2.3);
    });
  }

  private gong(t: number, level: number): void {
    const ctx = this.ctx!;
    [55, 82.7, 110.5, 147.3, 196.2].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * 1.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level / (i + 1.2), t + 0.04 + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 3.5 - i * 0.3);
      o.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverb);
      o.start(t);
      o.stop(t + 3.6);
    });
  }

  // ambience: crickets, wind, a far bell
  private startAmbience(): void {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 500;
    lp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.02;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lg = ctx.createGain();
    lg.gain.value = 0.014;
    lfo.connect(lg).connect(g.gain);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.05;
    const lg2 = ctx.createGain();
    lg2.gain.value = 260;
    lfo2.connect(lg2).connect(lp.frequency);
    n.connect(lp).connect(g).connect(this.ambBus);
    n.start();
    lfo.start();
    lfo2.start();
    this.wind = g;

    const loop = (): void => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + 0.05;
      if (this.ctx.state === 'running') {
        // cricket: a few quick chirps
        if (Math.random() < 0.7) {
          const f = 4200 + Math.random() * 900;
          const count = 2 + Math.floor(Math.random() * 3);
          for (let i = 0; i < count; i++) this.chirp(t + i * 0.07, f, 0.006 + Math.random() * 0.006);
        }
        if (Math.random() < 0.04)
          this.chime(t + Math.random(), 0.012, 1300 + Math.random() * 900, this.ambBus);
      }
      this.ambTimer = window.setTimeout(loop, 500 + Math.random() * 900);
    };

    loop();
  }

  private chirp(t: number, f: number, level: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const am = ctx.createOscillator();
    am.frequency.value = 60;
    const ag = ctx.createGain();
    ag.gain.value = level;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.005);
    g.gain.linearRampToValueAtTime(0, t + 0.045);
    am.connect(ag).connect(g.gain);
    o.connect(g).connect(this.ambBus);
    o.start(t);
    am.start(t);
    o.stop(t + 0.06);
    am.stop(t + 0.06);
  }

  setAmbience(level: number): void {
    if (this.ctx) this.ambBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.4);
    void this.wind;
    void this.ambTimer;
  }

  // effects
  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** The cut: a swish plus the spirit's own melody notes. */
  cut(pitches: number[], judge: 'perfect' | 'great' | 'good' | 'golden'): void {
    if (!this.ctx) return;
    const t = this.now();
    const lvl = judge === 'good' ? 0.11 : judge === 'great' ? 0.15 : 0.18;
    pitches.forEach((p, i) =>
      this.koto(p + 12, t + i * 0.035, lvl, judge === 'good' ? 0.9 : 1.7, false, this.sfxBus),
    );
    this.swish(t, judge === 'perfect' || judge === 'golden' ? 0.14 : 0.09);
    if (judge === 'perfect') this.chime(t + 0.01, 0.022, mtof(pitches[0] + 24), this.sfxBus);
    if (judge === 'golden') {
      for (let i = 0; i < 8; i++)
        this.koto(
          pitches[i % pitches.length] + 12 + Math.floor(i / 3) * 12,
          t + i * 0.05,
          0.1,
          1.4,
          false,
          this.sfxBus,
        );
      this.chime(t + 0.1, 0.05, 2093, this.sfxBus);
    }
  }

  swish(t = this.now(), level = 0.08): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(5200, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(bp).connect(g).connect(this.sfxBus);
    n.start(t, Math.random());
    n.stop(t + 0.2);
  }

  /** An empty stroke: very soft swish, rate-limited by the caller. */
  air(): void {
    this.swish(this.now(), 0.025);
  }

  wrong(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.noiseHit(t, 300, 2, 0.2, 0.15, this.sfxBus);
    this.koto(40, t, 0.12, 0.4, false, this.sfxBus);
  }

  miss(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now();
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.55);
    this.noiseHit(t, 180, 1, 0.15, 0.3, this.sfxBus);
  }

  lantern(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.noiseHit(t, 1800, 0.8, 0.25, 0.25, this.sfxBus); // paper tears
    this.chime(t + 0.02, 0.05, 620, this.sfxBus);
    this.chime(t + 0.02, 0.04, 655, this.sfxBus); // beating, unsettling
  }

  regrow(): void {
    if (!this.ctx) return;
    const t = this.now();
    [0, 4, 7, 12].forEach((s, i) => this.chime(t + i * 0.06, 0.02, 1046 * Math.pow(2, s / 12), this.sfxBus));
  }

  multUp(m: number): void {
    if (!this.ctx) return;
    const t = this.now();
    [0, 5, 7].forEach((s, i) => this.koto(69 + m * 2 + s, t + i * 0.06, 0.1, 1, false, this.sfxBus));
  }

  feverStart(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.gong(t, 0.25);
    for (let i = 0; i < 6; i++) this.taiko(t + i * 0.07, 0.15 + i * 0.03, this.sfxBus);
    for (let i = 0; i < 10; i++) this.chime(t + 0.2 + i * 0.05, 0.015, 1400 + i * 180, this.sfxBus);
    this.fever = true;
  }

  feverEnd(): void {
    this.fever = false;
  }

  click(): void {
    if (!this.ctx) return;
    this.clack(this.now(), 1.15, this.sfxBus);
  }

  hover(): void {
    if (!this.ctx) return;
    this.noiseHit(this.now(), 4200, 8, 0.02, 0.03, this.sfxBus);
  }

  charm(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.chime(t, 0.05, 1568, this.sfxBus);
    this.chime(t + 0.12, 0.04, 2093, this.sfxBus);
  }

  reveal(): void {
    if (!this.ctx) return;
    const t = this.now();
    [62, 66, 69, 74, 78, 81].forEach((m, i) => this.koto(m + 12, t + i * 0.07, 0.1, 1.6, false, this.sfxBus));
    this.chime(t + 0.45, 0.05, 2349, this.sfxBus);
  }

  nightClear(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.taiko(t, 0.3, this.sfxBus);
    [74, 76, 79, 81, 83, 86].forEach((m, i) =>
      this.koto(m, t + 0.1 + i * 0.08, 0.12, 1.8, false, this.sfxBus),
    );
    this.chime(t + 0.6, 0.04, 1760, this.sfxBus);
  }

  record(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.gong(t, 0.18);
    [62, 67, 69, 74, 79, 81, 86, 91].forEach((m, i) =>
      this.koto(m, t + i * 0.09, 0.12, 2, false, this.sfxBus),
    );
    for (let i = 0; i < 5; i++) this.chime(t + 0.8 + i * 0.12, 0.03, 1760 * Math.pow(2, i / 5), this.sfxBus);
  }

  gameOver(): void {
    if (!this.ctx) return;
    const t = this.now();
    this.gong(t, 0.3);
    [62, 60, 57, 55].forEach((m, i) => this.shakuhachiSfx(m, t + 0.3 + i * 0.35));
  }

  private shakuhachiSfx(m: number, t: number): void {
    const prev = this.musicBus;
    this.musicBus = this.sfxBus;
    this.shakuhachi(m, t, 0.5, 0.08);
    this.musicBus = prev;
  }

  koiAppear(): void {
    if (!this.ctx) return;
    const t = this.now();
    for (let i = 0; i < 7; i++) this.chime(t + i * 0.04, 0.012, 1760 + i * 220, this.sfxBus);
  }
}

export const sfx = new Sound();
