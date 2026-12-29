/**
 * One night = one short original song plus the spirits that ride on it, generated from a seed.
 * The melody's rhythm IS the chart: every spirit sits on a melody note, and cutting it plays that note.
 * Same seed -> same song and same spirits, which the daily run relies on.
 */
import {
  BEATS_PER_NIGHT,
  COUNT_IN,
  DIAGONALS_FROM,
  GOLDEN_MAX_PER_NIGHT,
  MIST_APPROACH,
  OMENS,
  OMEN_CHANCE,
  ENDLESS_FROM,
  approachFor,
  nightSeconds,
  unlockedAt,
  type Kind,
  type Omen,
} from './data';
import { Rng } from './rng';

export interface Note {
  id: number;
  /** Seconds from the start of the night when it reaches the cutting plane. */
  t: number;
  kind: Kind;
  /** Where it crosses the plane, -1..1 on both axes (y up). */
  x: number;
  y: number;
  /** Arrow masks: brush direction in radians (0 = right, PI/2 = up). */
  dir?: number;
  /** MIDI notes played when it is cut. */
  pitch: number[];
  /** Twin partner id. */
  pair?: number;
  /** Oni: second hit time. */
  t2?: number;
  /** Koi: seconds it stays in reach (centred on t). */
  dur?: number;
}

export interface Night {
  index: number; // 1-based night of this run
  level: number; // difficulty (endless night number, or the daily's mapped level)
  bpm: number;
  beat: number;
  seconds: number;
  approach: number;
  omen: Omen | null;
  root: number;
  scale: number[];
  /** One chord per bar (MIDI notes). */
  chords: number[][];
  bass: number[];
  /** Drum busyness 0..3. */
  drums: number;
  notes: Note[];
  seed: number;
}

/** Japanese pentatonic modes (semitones from the root). */
export const SCALES: { id: string; steps: number[] }[] = [
  { id: 'yo', steps: [0, 2, 5, 7, 9] },
  { id: 'in', steps: [0, 1, 5, 7, 8] },
  { id: 'hira', steps: [0, 2, 3, 7, 8] },
  { id: 'ryukyu', steps: [0, 4, 5, 7, 11] },
  { id: 'kumoi', steps: [0, 2, 3, 7, 9] },
];

export interface ChartOpts {
  index: number;
  level: number;
  bpm: number;
  seed: number;
  /** Endless only: nights from ENDLESS_FROM may bring an omen. Daily passes its own. */
  allowOmen: boolean;
  koiBoost: boolean;
}

const deg = (scale: number[], root: number, i: number): number =>
  root + 12 * Math.floor(i / scale.length) + scale[((i % scale.length) + scale.length) % scale.length];

export function makeNight(o: ChartOpts): Night {
  const rng = new Rng(o.seed);
  const { level, bpm } = o;
  const beat = 60 / bpm;
  const omen: Omen | null =
    o.allowOmen && level >= ENDLESS_FROM && rng.chance(OMEN_CHANCE) ? rng.pick(OMENS) : null;
  const scaleDef = rng.pick(SCALES);
  const scale = scaleDef.steps;
  const root = 50 + rng.int(0, 7);
  const has = (k: Kind): boolean => level >= unlockedAt(k);

  // harmony: four-bar progression over scale degrees, voiced as open quartal chords
  const progs = [
    [0, 3, 4, 0],
    [0, 2, 3, 4],
    [0, 4, 2, 3],
    [0, 3, 0, 4],
    [0, 1, 3, 4],
  ];

  const progA = rng.pick(progs);
  const progB = rng.pick(progs);
  const bars = BEATS_PER_NIGHT / 4;
  const chords: number[][] = [];
  const bass: number[] = [];
  for (let b = 0; b < bars; b++) {
    const section = Math.floor(b / 4);
    const p = section === 2 ? progB : progA;
    const d = p[b % 4];
    chords.push([
      deg(scale, root, d),
      deg(scale, root, d + 2),
      deg(scale, root, d + 3),
      deg(scale, root, d + 5),
    ]);
    bass.push(deg(scale, root - 12, d));
  }

  // rhythm: 8 eighth-note slots per bar. Phrases of 2 bars repeat so the song is learnable.
  const onP = Math.min(0.92, 0.36 + level * 0.07); // night 1 is sparse, night 8 is full
  const offP = level < 4 ? 0 : Math.min(0.5, 0.12 + (level - 4) * 0.05);

  const phrase = (): number[] => {
    const r: number[] = [];
    for (let s = 0; s < 16; s++) {
      const onBeat = s % 2 === 0;
      let hit = onBeat ? rng.chance(onP) : rng.chance(offP);
      if (level <= 2 && s % 4 === 2) hit = hit && rng.chance(0.55); // early nights breathe
      r.push(hit ? 1 : 0);
    }
    r[0] = 1; // phrases start on the downbeat
    r[15] = 0;
    if (level <= 3) r[14] = 0;
    return r;
  };

  const pitchWalk = (n: number, start: number): number[] => {
    const out: number[] = [];
    let i = start;
    for (let k = 0; k < n; k++) {
      i += rng.pick([-2, -1, -1, 1, 1, 2, 0, 3, -3]);
      i = Math.max(3, Math.min(12, i));
      out.push(i);
    }
    return out;
  };

  const phrA = phrase();
  const phrB = phrase();
  const phrC = phrase();
  const pitchesA = pitchWalk(16, 7);
  const pitchesB = pitchWalk(16, 9);
  const pitchesC = pitchWalk(16, 6);

  // Song form per two-bar phrase: A A' A B | B' A C A''  (8 phrases = 16 bars)
  const form: { r: number[]; p: number[]; vary: boolean }[] = [
    { r: phrA, p: pitchesA, vary: false },
    { r: phrA, p: pitchesA, vary: true },
    { r: phrB, p: pitchesB, vary: false },
    { r: phrB, p: pitchesB, vary: true },
    { r: phrC, p: pitchesC, vary: false },
    { r: phrA, p: pitchesA, vary: true },
    { r: phrC, p: pitchesC, vary: true },
    { r: phrA, p: pitchesA, vary: false },
  ];

  // place notes
  const notes: Note[] = [];
  let id = 0;
  let px = rng.next() * 1.2 - 0.6;
  let py = rng.next() * 0.8 - 0.4;
  let heading = rng.next() * Math.PI * 2;
  let lastT = -1;
  const occupied = new Set<number>(); // slot index
  const slotT = (slot: number): number => (COUNT_IN + slot * 0.5) * beat;
  const diag = level >= DIAGONALS_FROM;
  const twinP = has('twin') ? (omen === 'pairs' ? 0.3 : 0.11) : 0;
  const arrowP = has('arrow') ? Math.min(0.4, 0.22 + level * 0.012) : 0;
  const ghostP = has('ghost') ? 0.16 : 0;
  const oniP = has('oni') ? 0.06 : 0;

  form.forEach((ph, fi) => {
    for (let s = 0; s < 16; s++) {
      if (!ph.r[s]) continue;
      const slot = fi * 16 + s;
      if (occupied.has(slot)) continue;
      const t = slotT(slot);
      const gap = lastT < 0 ? 1 : t - lastT;
      lastT = t;
      // Flow: each spirit is a short step from the last, so strokes chain naturally.
      heading += (rng.next() - 0.5) * 1.6;
      const step = Math.max(0.28, Math.min(0.8, gap * 1.3));
      px += Math.cos(heading) * step;
      py += Math.sin(heading) * step * 0.8;
      if (px < -0.85 || px > 0.85) {
        heading = Math.PI - heading;
        px = Math.max(-0.85, Math.min(0.85, px));
      }
      if (py < -0.7 || py > 0.7) {
        heading = -heading;
        py = Math.max(-0.7, Math.min(0.7, py));
      }
      let pIdx = ph.p[s];
      if (ph.vary && s >= 10) pIdx = Math.max(3, Math.min(12, pIdx + rng.pick([-1, 1, 2])));
      if (fi === form.length - 1 && s >= 12) pIdx = 7; // resolve home
      const pitch = deg(scale, root, pIdx);
      const onBeat = s % 2 === 0;
      const r = rng.next();
      if (onBeat && r < twinP) {
        // Twins straddle the flow line, so one stroke along the flow can take both.
        const a = heading + Math.PI / 2;
        const sp = 0.3;
        const ax = Math.max(-0.85, Math.min(0.85, px + Math.cos(a) * sp));
        const ay = Math.max(-0.7, Math.min(0.7, py + Math.sin(a) * sp));
        const bx = Math.max(-0.85, Math.min(0.85, px - Math.cos(a) * sp));
        const by = Math.max(-0.7, Math.min(0.7, py - Math.sin(a) * sp));
        const i1 = id++;
        const i2 = id++;
        notes.push({ id: i1, t, kind: 'twin', x: ax, y: ay, pitch: [pitch], pair: i2 });
        notes.push({ id: i2, t, kind: 'twin', x: bx, y: by, pitch: [deg(scale, root, pIdx + 2)], pair: i1 });
        occupied.add(slot);
        continue;
      }
      if (onBeat && r < twinP + oniP && !occupied.has(slot + 2) && slot + 2 < BEATS_PER_NIGHT * 2) {
        occupied.add(slot + 1);
        occupied.add(slot + 2);
        occupied.add(slot);
        notes.push({
          id: id++,
          t,
          kind: 'oni',
          x: px,
          y: py,
          pitch: [pitch, deg(scale, root, pIdx + 5)],
          t2: slotT(slot + 2),
        });
        continue;
      }
      occupied.add(slot);
      if (rng.chance(arrowP)) {
        const q = diag ? Math.PI / 4 : Math.PI / 2;
        const dir = Math.round(heading / q) * q;
        notes.push({
          id: id++,
          t,
          kind: 'arrow',
          x: px,
          y: py,
          pitch: [pitch],
          dir: Math.atan2(Math.sin(dir), Math.cos(dir)),
        });
      } else if (rng.chance(ghostP)) {
        notes.push({ id: id++, t, kind: 'ghost', x: px, y: py, pitch: [pitch] });
      } else {
        notes.push({ id: id++, t, kind: 'wisp', x: px, y: py, pitch: [pitch] });
      }
    }
  });

  // golden koi: swims through a quiet stretch; notes in its way are removed.
  if (has('koi')) {
    let chance = omen === 'moon' ? 1 : 0.45;
    if (o.koiBoost) chance = Math.min(1, chance * 2);
    const maxKoi = Math.min(GOLDEN_MAX_PER_NIGHT, omen === 'moon' ? 3 : o.koiBoost ? 2 : 1);
    const used: number[] = [];
    for (let k = 0; k < maxKoi && rng.chance(k === 0 ? chance : chance * 0.5); k++) {
      const bar = rng.int(3, 13);
      if (used.some((u) => Math.abs(u - bar) < 3)) continue;
      used.push(bar);
      const t = (COUNT_IN + bar * 4 + 2) * beat;
      const dur = 2.5 * beat + 0.6;
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        const end = n.t2 ?? n.t;
        if (end > t - dur / 2 - 0.25 && n.t < t + dur / 2 + 0.25) notes.splice(i, 1);
      }
      notes.push({
        id: id++,
        t,
        kind: 'koi',
        x: 0,
        y: rng.next() * 0.6 - 0.3,
        pitch: [deg(scale, root, 10), deg(scale, root, 12), deg(scale, root, 14)],
        dur,
        dir: rng.chance(0.5) ? 1 : -1,
      });
    }
  }
  // A twin whose partner was removed becomes a plain wisp.
  const ids = new Set(notes.map((n) => n.id));
  for (const n of notes)
    if (n.kind === 'twin' && (n.pair === undefined || !ids.has(n.pair))) {
      n.kind = 'wisp';
      n.pair = undefined;
    }

  // sacred lanterns: drift through gaps, away from nearby spirits. Never cut them.
  if (has('lantern')) {
    const perBar = Math.min(0.5, 0.18 + level * 0.025);
    for (let b = 1; b < bars; b++) {
      if (!rng.chance(perBar)) continue;
      const t = (COUNT_IN + b * 4 + rng.int(0, 7) * 0.5 + 0.25) * beat;
      if (notes.some((n) => Math.abs(n.t - t) < 0.22 || (n.t2 !== undefined && Math.abs(n.t2 - t) < 0.22)))
        continue;
      const near = notes.filter((n) => Math.abs(n.t - t) < 1.2);
      let best = { x: 0, y: 0, d: -1 };
      for (let k = 0; k < 8; k++) {
        const x = rng.next() * 1.6 - 0.8;
        const y = rng.next() * 1.2 - 0.6;
        const d = near.reduce((m, n) => Math.min(m, Math.hypot(n.x - x, n.y - y)), 9);
        if (d > best.d) best = { x, y, d };
      }
      if (best.d < 0.45) continue;
      notes.push({ id: id++, t, kind: 'lantern', x: best.x, y: best.y, pitch: [] });
    }
  }

  notes.sort((a, b) => a.t - b.t);
  const drums = level <= 2 ? 0 : level <= 4 ? 1 : level <= 8 ? 2 : 3;
  return {
    index: o.index,
    level,
    bpm,
    beat,
    seconds: nightSeconds(bpm),
    approach: approachFor(level) * (omen === 'mist' ? MIST_APPROACH : 1),
    omen,
    root,
    scale,
    chords,
    bass,
    drums,
    notes,
    seed: o.seed,
  };
}
