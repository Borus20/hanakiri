/**
 * A run: nights, score, combo, petals (lives), Hanafubuki fever and charms. Pure logic, no drawing.
 */
import { makeNight, type Night, type Note } from './chart';
import {
  BLADES,
  CHARMS,
  CHARM_VALUES,
  DAILY_NIGHTS,
  DIR_BONUS,
  FEVER,
  GOLDEN_POINTS,
  INK_MULT,
  MAX_PETALS,
  POINTS,
  REGROW_CRANE,
  REGROW_EVERY,
  TWIN_BONUS,
  WINDOW,
  bpmFor,
  goodWindow,
  dailyBpm,
  dailyLevel,
  multFor,
  rating,
  type CharmId,
  type Judge,
  type Omen,
} from './data';
import { Rng, hashString } from './rng';

export type Mode = 'endless' | 'daily';
export type NoteState = 'pending' | 'cracked' | 'cut' | 'missed' | 'passed';

export interface LiveNote extends Note {
  state: NoteState;
  /** Time of the cut (for the split animation). */
  cutAt?: number;
  /** Angle of the stroke that cut it, radians (y up). */
  cutAngle?: number;
}

export interface NightStats {
  perfect: number;
  great: number;
  good: number;
  miss: number;
  wrong: number;
  lanterns: number;
  koi: number;
  total: number;
  score: number;
  maxCombo: number;
  failed: boolean;
  omen: Omen | null;
}

export interface HitResult {
  judge: Judge | 'wrong' | 'golden';
  points: number;
  combo: number;
  mult: number;
  feverStarted: boolean;
  regrew: boolean;
  offset: number;
}

const emptyStats = (omen: Omen | null): NightStats => ({
  perfect: 0,
  great: 0,
  good: 0,
  miss: 0,
  wrong: 0,
  lanterns: 0,
  koi: 0,
  total: 0,
  score: 0,
  maxCombo: 0,
  failed: false,
  omen,
});

export function dailySeed(day: number): number {
  return hashString(`hanakiri/daily/${day}`);
}

export class Run {
  readonly mode: Mode;
  readonly seed: number;
  readonly day: number;
  nightIndex = 0;
  night!: Night;
  notes: LiveNote[] = [];
  score = 0;
  combo = 0;
  maxCombo = 0;
  petals = MAX_PETALS;
  fever = 0;
  /** Night time (s) when the current Hanafubuki ends; 0 = not active. */
  feverUntil = 0;
  charms = new Set<CharmId>();
  foxUsed = false;
  stats: NightStats[] = [];
  /** Cumulative score at the end of each night, for "record pace". */
  curve: number[] = [];
  over = false;
  /** Anti-cheat: signed timing offsets of every cut, ms. */
  offsets: number[] = [];
  decisions = 0;

  constructor(mode: Mode, seed: number, day = 0) {
    this.mode = mode;
    this.seed = seed >>> 0;
    this.day = day;
  }

  get cur(): NightStats {
    return this.stats[this.stats.length - 1];
  }

  get maxNights(): number {
    return this.mode === 'daily' ? DAILY_NIGHTS : Infinity;
  }

  /** Builds the next night. */
  startNight(): Night {
    this.nightIndex++;
    const i = this.nightIndex;
    const daily = this.mode === 'daily';
    this.night = makeNight({
      index: i,
      level: daily ? dailyLevel(i - 1) : i,
      bpm: daily ? dailyBpm(i - 1) : bpmFor(i),
      seed: hashString(`${this.seed}:${i}`),
      allowOmen: true,
      koiBoost: this.charms.has('koi'),
    });
    this.notes = this.night.notes.map((n) => ({ ...n, state: 'pending' as NoteState }));
    this.stats.push(emptyStats(this.night.omen));
    this.cur.total = this.notes.reduce(
      (s, n) =>
        s +
        (n.kind === 'lantern' || n.kind === 'koi'
          ? 0
          : n.kind === 'oni' && !this.charms.has('tsuba')
            ? 2
            : 1),
      0,
    );
    this.foxUsed = false;
    this.feverUntil = 0;
    return this.night;
  }

  endNight(): void {
    this.curve.push(this.score);
  }

  // windows & helpers
  windowScale(): number {
    return this.charms.has('moon') ? 1 + CHARM_VALUES.moon / 100 : 1;
  }

  judgeOf(offset: number): Judge | null {
    const a = Math.abs(offset);
    const k = this.windowScale();
    if (a <= WINDOW.perfect * k) return 'perfect';
    if (a <= WINDOW.great * k) return 'great';
    if (a <= goodWindow(this.night.level)) return 'good';
    return null;
  }

  feverOn(now: number): boolean {
    return this.feverUntil > now;
  }

  private startFever(now: number): void {
    const beats = FEVER.beats * (this.charms.has('rain') ? 2 : 1);
    this.feverUntil = Math.max(this.feverUntil, now) + beats * this.night.beat;
    this.fever = 0;
  }

  private multiply(base: number, now: number): { pts: number; mult: number } {
    const mult = multFor(this.combo);
    let pts = base * mult;
    if (this.feverOn(now)) pts *= FEVER.mult;
    if (this.charms.has('ink')) pts *= INK_MULT;
    return { pts: Math.round(pts), mult };
  }

  private addCombo(): boolean {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.cur.maxCombo = Math.max(this.cur.maxCombo, this.combo);
    const every = this.charms.has('crane') ? REGROW_CRANE : REGROW_EVERY;
    if (this.combo % every === 0 && this.petals < MAX_PETALS) {
      this.petals++;
      return true;
    }
    return false;
  }

  // outcomes
  /**
   * A stroke cut a spirit. `dirOk` only matters for arrow masks; `twinBoth` = its twin went in the same stroke.
   */
  hit(n: LiveNote, now: number, dirOk: boolean, twinBoth: boolean): HitResult {
    const target = n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t;
    const offset = now - target;
    this.decisions++;
    this.offsets.push(Math.round(offset * 1000));
    if (n.kind === 'koi') {
      n.state = 'cut';
      this.cur.koi++;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const { pts, mult } = this.multiply(GOLDEN_POINTS, now);
      this.score += pts;
      this.cur.score += pts;
      this.startFever(now);
      return {
        judge: 'golden',
        points: pts,
        combo: this.combo,
        mult,
        feverStarted: true,
        regrew: false,
        offset,
      };
    }
    let judge: Judge = this.judgeOf(offset) ?? 'good';
    if (n.kind === 'arrow' && !dirOk) {
      if (!this.charms.has('bell')) {
        n.state = 'cut';
        this.cur.wrong++;
        this.combo = 0;
        return { judge: 'wrong', points: 0, combo: 0, mult: 1, feverStarted: false, regrew: false, offset };
      }
      judge = 'good';
    }
    let base = POINTS[judge];
    if (n.kind === 'arrow' && dirOk) base *= 1 + DIR_BONUS;
    if (n.kind === 'twin' && twinBoth) base += TWIN_BONUS;
    this.cur[judge]++;
    const regrew = this.addCombo();
    const { pts, mult } = this.multiply(base, now);
    this.score += pts;
    this.cur.score += pts;
    let feverStarted = false;
    if (!this.feverOn(now)) {
      const gain = judge === 'perfect' ? FEVER.perfect : judge === 'great' ? FEVER.great : 0;
      this.fever += gain * (this.charms.has('drum') ? 1 + CHARM_VALUES.drum / 100 : 1);
      if (this.fever >= FEVER.full) {
        this.startFever(now);
        feverStarted = true;
      }
    }
    if (n.kind === 'oni' && n.state === 'pending' && !this.charms.has('tsuba')) n.state = 'cracked';
    else n.state = 'cut';
    return { judge, points: pts, combo: this.combo, mult, feverStarted, regrew, offset };
  }

  /** Twin bonus for the first twin, paid when its partner falls to the same stroke. */
  twinBonus(now: number): number {
    const { pts } = this.multiply(TWIN_BONUS, now);
    this.score += pts;
    this.cur.score += pts;
    return pts;
  }

  /** A spirit got through. Returns true if it cost a petal. */
  miss(n: LiveNote): boolean {
    if (n.kind === 'koi') {
      n.state = 'passed';
      return false;
    }
    const wasPending = n.state === 'pending';
    n.state = 'missed';
    this.cur.miss += n.kind === 'oni' && wasPending && !this.charms.has('tsuba') ? 2 : 1;
    this.combo = 0;
    return this.losePetal();
  }

  /** A sacred lantern was cut. */
  cutLantern(n: LiveNote, now: number): boolean {
    n.state = 'cut';
    n.cutAt = now;
    this.cur.lanterns++;
    this.combo = 0;
    return this.losePetal();
  }

  private losePetal(): boolean {
    if (this.charms.has('fox') && !this.foxUsed) {
      this.foxUsed = true;
      return false;
    }
    this.petals--;
    if (this.petals <= 0) {
      this.petals = 0;
      this.over = true;
      this.cur.failed = true;
    }
    return true;
  }

  accuracy(s: NightStats = this.cur): number {
    if (!s.total) return 1;
    return Math.min(1, (s.perfect + s.great * 0.7 + s.good * 0.4) / s.total);
  }

  totals(): NightStats {
    const t = emptyStats(null);
    for (const s of this.stats) {
      t.perfect += s.perfect;
      t.great += s.great;
      t.good += s.good;
      t.miss += s.miss;
      t.wrong += s.wrong;
      t.lanterns += s.lanterns;
      t.koi += s.koi;
      t.total += s.total;
      t.score += s.score;
      t.maxCombo = Math.max(t.maxCombo, s.maxCombo);
    }
    return t;
  }

  /** Nights fully cleared. */
  get cleared(): number {
    return this.stats.filter((s) => !s.failed).length;
  }

  // charms
  /** Three charms to choose from after a night; seeded, so the daily offers the same to everyone. */
  offerCharms(unlockedNight: number): CharmId[] {
    const rng = new Rng(hashString(`${this.seed}:charms:${this.nightIndex}`));
    const pool = CHARMS.filter(
      (c) => (this.mode === 'daily' || c.unlock <= unlockedNight) && (c.repeat || !this.charms.has(c.id)),
    )
      .filter((c) => c.id !== 'blossom' || this.petals < MAX_PETALS)
      .map((c) => c.id);
    rng.shuffle(pool);
    return pool.slice(0, 3);
  }

  take(id: CharmId): void {
    if (id === 'blossom') this.petals = Math.min(MAX_PETALS, this.petals + CHARM_VALUES.blossom);
    else this.charms.add(id);
  }

  // sharing
  shareText(url: string, num: (n: number) => string): string {
    const head =
      this.mode === 'daily' ? `HANAKIRI 🌸 Daily #${this.day}` : `HANAKIRI 🌸 Night ${this.nightIndex}`;
    const row = this.stats.map((s) => rating(this.accuracy(s), s.failed)).join('');
    const pad = this.mode === 'daily' ? '▫️'.repeat(Math.max(0, DAILY_NIGHTS - this.stats.length)) : '';
    const t = this.totals();
    const judged = t.perfect + t.great + t.good + t.miss + t.wrong;
    const perf = judged ? Math.round((t.perfect / judged) * 100) : 0;
    return [
      head,
      row + pad,
      `✨ ${num(this.score)} · 🔥 ${t.maxCombo} · 🎯 ${perf}%${t.koi ? ` · 🎏${t.koi}` : ''}`,
      url,
    ]
      .filter(Boolean)
      .join('\n');
  }
}

export function bladeUnlocked(id: string, bestNight: number, streak: number): boolean {
  const b = BLADES.find((x) => x.id === id);
  if (!b) return false;
  if (b.streak !== undefined) return streak >= b.streak;
  return bestNight >= (b.night ?? 0);
}
