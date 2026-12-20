/** Everything persisted between visits lives in one localStorage record. */
import type { BladeId } from './game/data';

export interface LocalRun {
  name: string;
  score: number;
  night: number;
  date: string;
}

export interface SaveData {
  lang: string | null;
  sound: boolean;
  music: boolean;
  /** Graphics: auto picks by measured frame rate. */
  quality: 'auto' | 'high' | 'medium' | 'low';
  /** First run shows coach marks on the first night. */
  tutorialDone: boolean;
  bestScore: number;
  bestNight: number;
  /** Cumulative score at the end of each night of the best run ("record pace"). */
  bestCurve: number[];
  runs: LocalRun[]; // local top 10 (endless)
  nick: string;
  clientId: string;
  /** Best daily result per day number (only the last few days are kept). */
  dailies: { num: number; score: number; row: string }[];
  streak: { last: number; count: number };
  plays: number;
  blade: BladeId;
  /** Spirit kinds already introduced with a card. */
  seen: string[];
  /** Country the server put us in last time (two-letter code), for the "my country" board. */
  country?: string | null;
  /** A finished run that couldn't be sent (offline / server asleep); retried on the next visit. */
  pending?: PendingScore | null;
}

export interface PendingScore {
  run: string;
  mode: string;
  score: number;
  night: number;
  stats: RunStats;
}

/** What the anti-cheat on the server looks at. */
export interface RunStats {
  decisions: number;
  /** Signed timing offset of each cut, ms (humans scatter; scripts don't). */
  rt: number[];
  untrusted: number; // input events sent by scripts, not by a person
  webdriver: boolean; // browser driven by automation
}

const KEY = 'hanakiri/v1';

function defaults(): SaveData {
  return {
    lang: null,
    sound: true,
    music: true,
    quality: 'auto',
    tutorialDone: false,
    bestScore: 0,
    bestNight: 0,
    bestCurve: [],
    runs: [],
    nick: '',
    clientId: Math.random().toString(36).slice(2) + Date.now().toString(36),
    dailies: [],
    streak: { last: 0, count: 0 },
    plays: 0,
    blade: 'sakura',
    seen: [],
  };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...(JSON.parse(raw) as Partial<SaveData>) };
  } catch {
    /* private mode or corrupted: start fresh */
  }
  return defaults();
}

export const save: SaveData = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage full or blocked: the game still works, it just forgets */
  }
}

/** Records a finished endless run. Returns true if it is a new personal best. */
export function recordRun(score: number, night: number, curve: number[]): boolean {
  const isBest = score > save.bestScore;
  if (isBest) {
    save.bestScore = score;
    save.bestCurve = curve.slice();
  }
  save.bestNight = Math.max(save.bestNight, night);
  save.runs.push({ name: save.nick || '—', score, night, date: new Date().toISOString().slice(0, 10) });
  save.runs.sort((a, b) => b.score - a.score);
  save.runs = save.runs.slice(0, 10);
  save.plays++;
  persist();
  return isBest;
}

export function dailyBest(num: number): { num: number; score: number; row: string } | undefined {
  return save.dailies.find((d) => d.num === num);
}

/** Records a daily run and updates the day streak. Returns true if it beat today's earlier try. */
export function recordDaily(num: number, score: number, row: string): boolean {
  const prev = dailyBest(num);
  const better = !prev || score > prev.score;
  if (better) {
    save.dailies = save.dailies.filter((d) => d.num !== num);
    save.dailies.push({ num, score, row });
    save.dailies.sort((a, b) => b.num - a.num);
    save.dailies = save.dailies.slice(0, 14);
  }
  if (save.streak.last === num - 1) save.streak = { last: num, count: save.streak.count + 1 };
  else if (save.streak.last !== num) save.streak = { last: num, count: 1 };
  save.plays++;
  persist();
  return better;
}

/** Streak still alive today (played yesterday or today)? */
export function liveStreak(today: number): number {
  return save.streak.last >= today - 1 ? save.streak.count : 0;
}
