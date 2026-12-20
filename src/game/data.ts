/**
 * Every rule and number of HANAKIRI lives here. The How to play screen, the game and the
 * server-side anti-cheat limits (supabase/schema.sql) are all derived from these constants.
 * If you change one, update the matching line in schema.sql (search for "keep in sync").
 */
import type { Key } from '../i18n';

// ---------------------------------------------------------------- timing
/** Beats of music in one night (16 bars of 4/4). */
export const BEATS_PER_NIGHT = 64;
/** Count-in beats before the first spirit arrives. */
export const COUNT_IN = 4;
export const BPM_START = 72;
export const BPM_STEP = 6;
export const BPM_MAX = 150;
/** Tempo of an endless night. */
export const bpmFor = (night: number): number => Math.min(BPM_MAX, BPM_START + BPM_STEP * (night - 1));
/** Seconds a night lasts (count-in + music). Nothing in the game ever makes a night shorter. */
export const nightSeconds = (bpm: number): number => ((COUNT_IN + BEATS_PER_NIGHT) * 60) / bpm;
/** Seconds a spirit needs from the grove to the cutting plane. */
export const approachFor = (level: number): number => Math.max(0.95, 2.2 - 0.12 * (level - 1));

/** Timing windows (± seconds around the beat). */
export const WINDOW = { perfect: 0.055, great: 0.11, good: 0.17 };
/** Early nights forgive more: the outer (Good) window is this much wider on night 1 and narrows to normal by EASY_UNTIL. */
export const EASY_WINDOW = 1.5;
export const EASY_UNTIL = 5;
/** The Good window (± seconds) at a difficulty level. Perfect and Great never change. */
export const goodWindow = (level: number): number =>
  WINDOW.good * (1 + ((EASY_WINDOW - 1) * Math.max(0, EASY_UNTIL - level)) / (EASY_UNTIL - 1));
export type Judge = 'perfect' | 'great' | 'good';

// ---------------------------------------------------------------- score
export const POINTS: Record<Judge, number> = { perfect: 100, great: 60, good: 30 };
/** Cutting an arrow mask in its brush direction. */
export const DIR_BONUS = 0.5;
/** Each twin, when both are cut by one stroke. */
export const TWIN_BONUS = 50;
/** Golden koi, flat. */
export const GOLDEN_POINTS = 500;
/** Combo needed for each multiplier step: x1, x2, x3, x4, x5. */
export const MULT_AT = [0, 10, 25, 50, 100] as const;
export const multFor = (combo: number): number => {
  let m = 1;
  for (let i = 0; i < MULT_AT.length; i++) if (combo >= MULT_AT[i]) m = i + 1;
  return m;
};
/** Hanafubuki (blossom storm): fever that doubles every point. */
export const FEVER = { perfect: 5, great: 2, full: 100, beats: 16, mult: 2 };
export const INK_MULT = 1.15;

// ---------------------------------------------------------------- petals (lives)
export const MAX_PETALS = 5;
export const REGROW_EVERY = 30;
export const REGROW_CRANE = 20;

// ---------------------------------------------------------------- hard limits (also on the server)
/** At most this many golden koi in one night, whatever the luck. */
export const GOLDEN_MAX_PER_NIGHT = 3;
/** Spirits sit on an eighth-note grid; a twin pair is two spirits in one slot. */
export const MAX_HITS_PER_NIGHT = BEATS_PER_NIGHT * 2 * 2;
/** Best possible score for one spirit / one koi: every bonus, x5 combo, fever, plum ink. */
export const MAX_PER_SPIRIT = (POINTS.perfect * (1 + DIR_BONUS) + TWIN_BONUS) * 5 * FEVER.mult * INK_MULT; // 2300
export const MAX_PER_GOLDEN = GOLDEN_POINTS * 5 * FEVER.mult * INK_MULT; // 5750

// ---------------------------------------------------------------- spirits
export type Kind = 'wisp' | 'arrow' | 'twin' | 'oni' | 'ghost' | 'lantern' | 'koi';

/** Endless night where each new thing first appears. */
export const UNLOCKS: { night: number; kind: Kind }[] = [
  { night: 1, kind: 'wisp' },
  { night: 2, kind: 'lantern' },
  { night: 2, kind: 'koi' },
  { night: 3, kind: 'arrow' },
  { night: 4, kind: 'twin' },
  { night: 5, kind: 'oni' },
  { night: 6, kind: 'ghost' },
];
export const ENDLESS_FROM = 7; // omens start
export const DIAGONALS_FROM = 8; // arrow masks may point diagonally
export const unlockedAt = (k: Kind): number => UNLOCKS.find((u) => u.kind === k)?.night ?? 1;

export const KIND_ICON: Record<Kind, string> = {
  wisp: '👻', arrow: '➶', twin: '♊', oni: '👹', ghost: '🌫️', lantern: '🏮', koi: '🐟',
};
export const KIND_NAME: Record<Kind, Key> = {
  wisp: 'k_wisp', arrow: 'k_arrow', twin: 'k_twin', oni: 'k_oni', ghost: 'k_ghost', lantern: 'k_lantern', koi: 'k_koi',
};
export const KIND_HINT: Record<Kind, Key> = {
  wisp: 'kh_wisp', arrow: 'kh_arrow', twin: 'kh_twin', oni: 'kh_oni', ghost: 'kh_ghost', lantern: 'kh_lantern', koi: 'kh_koi',
};

// ---------------------------------------------------------------- omens (endless events)
export type Omen = 'moon' | 'gale' | 'mist' | 'pairs';
export const OMENS: Omen[] = ['moon', 'gale', 'mist', 'pairs'];
export const OMEN_ICON: Record<Omen, string> = { moon: '🌕', gale: '🍃', mist: '🌫️', pairs: '🎎' };
export const OMEN_NAME: Record<Omen, Key> = { moon: 'o_moon', gale: 'o_gale', mist: 'o_mist', pairs: 'o_pairs' };
export const OMEN_HINT: Record<Omen, Key> = { moon: 'oh_moon', gale: 'oh_gale', mist: 'oh_mist', pairs: 'oh_pairs' };
export const OMEN_CHANCE = 0.55;
export const MIST_APPROACH = 0.7;

// ---------------------------------------------------------------- charms (picked between nights)
export type CharmId = 'moon' | 'blossom' | 'ink' | 'blade' | 'fox' | 'drum' | 'bell' | 'crane' | 'tsuba' | 'eye' | 'koi' | 'rain';
export interface Charm {
  id: CharmId;
  icon: string;
  /** Best endless night needed to unlock it (0 = from the start). */
  unlock: number;
  /** Can be offered again after being taken. */
  repeat?: boolean;
}
export const CHARMS: Charm[] = [
  { id: 'moon', icon: '🌙', unlock: 0 },
  { id: 'blossom', icon: '🌸', unlock: 0, repeat: true },
  { id: 'ink', icon: '🖌️', unlock: 0 },
  { id: 'blade', icon: '🗡️', unlock: 0 },
  { id: 'fox', icon: '🦊', unlock: 0 },
  { id: 'drum', icon: '🥁', unlock: 0 },
  { id: 'bell', icon: '🎐', unlock: 3 },
  { id: 'crane', icon: '🕊️', unlock: 4 },
  { id: 'tsuba', icon: '⚔️', unlock: 5 },
  { id: 'eye', icon: '👁️', unlock: 6 },
  { id: 'koi', icon: '🎏', unlock: 8 },
  { id: 'rain', icon: '☔', unlock: 10 },
];
export const CHARM_NAME = (id: CharmId): Key => `c_${id}` as Key;
export const CHARM_DESC = (id: CharmId): Key => `cd_${id}` as Key;
/** Numbers the charm descriptions quote. */
export const CHARM_VALUES = { moon: 30, blossom: 2, ink: 15, blade: 30, drum: 50 };

// ---------------------------------------------------------------- blades (cosmetic trails)
export type BladeId = 'sakura' | 'moon' | 'foxfire' | 'gold' | 'ink' | 'dawn';
export interface Blade {
  id: BladeId;
  /** Glow, core and spark colours of the stroke. */
  colors: [string, string, string];
  /** Unlocked when the best endless night reaches this (0 = from the start). */
  night?: number;
  /** Or by a daily streak of this many days. */
  streak?: number;
}
export const BLADES: Blade[] = [
  { id: 'sakura', colors: ['#ff7eb6', '#fff4fa', '#ffd1e6'], night: 0 },
  { id: 'moon', colors: ['#8fb8ff', '#ffffff', '#d8e6ff'], night: 4 },
  { id: 'foxfire', colors: ['#3fe6d0', '#eafffb', '#8affea'], night: 7 },
  { id: 'gold', colors: ['#ffbf3c', '#fff6d8', '#ffe38a'], night: 9 },
  { id: 'ink', colors: ['#e0303c', '#1a1016', '#ff6a74'], streak: 3 },
  { id: 'dawn', colors: ['#ff9ad5', '#ffffff', '#9ef0ff'], night: 12 },
];

// ---------------------------------------------------------------- daily
export const DAILY_NIGHTS = 5;
/** Daily night i (0-based) plays like endless night DAILY_LEVEL(i), every spirit unlocked. */
export const dailyLevel = (i: number): number => 2 + 2 * i;
export const dailyBpm = (i: number): number => 92 + 8 * i;
/** Day number since 2026-01-01 (UTC), the daily's id. */
export function dayNumber(d = new Date()): number {
  return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(2026, 0, 1)) / 86400000) + 1;
}

// ---------------------------------------------------------------- ratings for the share card
export function rating(acc: number, failed: boolean): string {
  if (failed) return '🥀';
  if (acc >= 0.95) return '🌸';
  if (acc >= 0.85) return '💮';
  if (acc >= 0.7) return '🌼';
  return '🍂';
}
