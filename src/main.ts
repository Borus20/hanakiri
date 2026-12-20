/**
 * HANAKIRI — game flow, input, HUD and the main loop.
 */
import './styles.css';
import * as THREE from 'three';
import { sfx } from './audio';
import { PLAY_URL, isOfficialHost } from './config';
import type { Night } from './game/chart';
import {
  BLADES, CHARMS, CHARM_DESC, CHARM_NAME, CHARM_VALUES, DAILY_NIGHTS, FEVER, KIND_HINT, KIND_ICON, KIND_NAME, MAX_PETALS,
  MULT_AT, OMEN_HINT, OMEN_ICON, OMEN_NAME, REGROW_CRANE, REGROW_EVERY, dayNumber, goodWindow, multFor, rating,
  type CharmId, type Kind,
} from './game/data';
import { Run, bladeUnlocked, dailySeed, type HitResult, type LiveNote } from './game/session';
import { fmtNum, t } from './i18n';
import { beginRun, checkpoint, cleanName, fetchTop, flushPending, modeKey, online, rankFor, submitScore } from './net/leaderboard';
import { dailyBest, liveStreak, persist, recordDaily, recordRun, save } from './save';
import { notePos } from './scene/spirits';
import { World, type Quality } from './scene/world';
import { foxSvg, lifeFlower, sealSvg } from './ui/art';
import { Brush } from './ui/brush';
import { $, $$, L, confetti, countUp, esc, floatText, h } from './ui/dom';
import { applyLanguage, closeModal, modalOpen, openBlades, openBoard, openHowto, openSettings } from './ui/screens';

// ---------------------------------------------------------------- setup
applyLanguage(save.lang);
sfx.soundOn = save.sound;
sfx.musicOn = save.music;

const glCanvas = $<HTMLCanvasElement>('#gl');
const brushCanvas = $<HTMLCanvasElement>('#brush');
const ui = $('#ui');
let world: World;
try {
  world = new World(glCanvas);
} catch (e) {
  $('#boot p').textContent = 'WebGL is not available on this device.';
  throw e;
}
const brush = new Brush(brushCanvas);
const params = new URLSearchParams(location.search);
const DEV = import.meta.env.DEV;
const AUTO = DEV && params.has('auto');
const isTouch = matchMedia('(pointer: coarse)').matches;

function currentQuality(): Quality {
  if (save.quality !== 'auto') return save.quality;
  return autoQ;
}
let autoQ: Quality = isTouch ? 'medium' : 'high';

function resize(): void {
  const w = window.innerWidth;
  const hh = window.innerHeight;
  world.resize(w, hh);
  brush.resize(w, hh);
  document.documentElement.classList.toggle('portrait', hh > w);
  document.documentElement.classList.toggle('short', hh < 520);
}
world.setQuality(currentQuality());
resize();
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

function applyBlade(): void {
  const b = BLADES.find((x) => x.id === save.blade) ?? BLADES[0];
  brush.colors = b.colors;
}
applyBlade();

// ---------------------------------------------------------------- state
type State = 'menu' | 'intro' | 'play' | 'paused' | 'clear' | 'over';
let state: State = 'menu';
let run: Run | null = null;
let nightT0 = 0;
let introUntil = 0;
let feverShown = false;
let lastMult = 1;
let strokeId = 0;
let untrusted = 0;
let overTimer = 0;
let shownScore = 0;
let countShown = -1;
const twinStroke = new Map<number, number>();
const tags = new Map<number, HTMLElement>();
let newKinds: Kind[] = [];
const prevBest = { night: save.bestNight, streak: save.streak.count };

const gameNow = (): number => sfx.time() - nightT0;

// ---------------------------------------------------------------- HUD
function hudHtml(): string {
  return `<div id="hud" class="hud">
    <div class="hud-top">
      <div class="hud-score glass">
        <div class="hs-val mono" id="h-score">0</div>
        <div class="hs-sub"><span id="h-night"></span><span id="h-omen" class="chip"></span><span id="h-pace" class="chip pace">▲ ${L('record_pace')}</span></div>
      </div>
      <div class="hud-prog"><div class="hp-bar"><i id="h-prog"></i></div></div>
      <div class="hud-right">
        <div id="h-life" class="hud-life">${lifeFlower(MAX_PETALS)}</div>
        <button id="h-pause" class="icon-btn glass" aria-label="${L('paused')}">❚❚</button>
      </div>
    </div>
    <div class="hud-bottom">
      <div class="hud-combo" id="h-combo-wrap">
        <div class="hc-mult" id="h-mult"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="hm-bg"/><circle cx="20" cy="20" r="17" class="hm-fg" id="h-mult-ring"/></svg><b id="h-mult-x">×1</b></div>
        <div class="hc-num"><b id="h-combo" class="mono">0</b><small>${L('combo')}</small></div>
      </div>
      <div class="hud-fever" id="h-fever"><div class="hf-bar"><i id="h-fever-fill"></i></div><span>${L('fever')}</span></div>
    </div>
    <div id="h-center" class="hud-center"></div>
    <div id="h-banner" class="hud-banner"></div>
  </div>`;
}

let hud: HTMLElement | null = null;
function showHud(): void {
  hud?.remove();
  hud = h(hudHtml());
  ui.appendChild(hud);
  $('#h-pause', hud).onclick = (e) => {
    e.stopPropagation();
    pause();
  };
  updateLife(true);
}

function updateLife(instant = false, lost = false, gained = false): void {
  if (!hud || !run) return;
  const wrap = $('#h-life', hud);
  wrap.innerHTML = lifeFlower(run.petals);
  if (lost && !instant) {
    wrap.classList.remove('hit');
    void wrap.offsetWidth;
    wrap.classList.add('hit');
    // a petal flutters away from the flower
    const r = wrap.getBoundingClientRect();
    const p = h(`<i class="fall-petal"></i>`);
    p.style.left = `${r.left + r.width / 2}px`;
    p.style.top = `${r.top + r.height / 2}px`;
    $('#fx').appendChild(p);
    setTimeout(() => p.remove(), 1600);
  }
  if (gained) {
    wrap.classList.remove('grow');
    void wrap.offsetWidth;
    wrap.classList.add('grow');
  }
}

function banner(html: string, cls = '', ms = 1600): void {
  if (!hud) return;
  const b = $('#h-banner', hud);
  b.className = `hud-banner show ${cls}`;
  b.innerHTML = html;
  clearTimeout((b as unknown as { _t: number })._t);
  (b as unknown as { _t: number })._t = window.setTimeout(() => (b.className = 'hud-banner'), ms);
}

function center(html: string, cls = ''): void {
  if (!hud) return;
  const c = $('#h-center', hud);
  c.className = `hud-center ${cls}`;
  c.innerHTML = html;
}

function updateHud(now: number): void {
  if (!hud || !run) return;
  const night = run.night;
  shownScore += (run.score - shownScore) * 0.25;
  if (Math.abs(run.score - shownScore) < 1) shownScore = run.score;
  $('#h-score', hud).textContent = fmtNum(Math.round(shownScore));
  $('#h-combo', hud).textContent = String(run.combo);
  const m = multFor(run.combo);
  $('#h-mult-x', hud).textContent = `×${m}`;
  const lo = MULT_AT[m - 1];
  const hi = MULT_AT[m] ?? lo;
  const frac = m >= MULT_AT.length ? 1 : (run.combo - lo) / (hi - lo);
  ($('#h-mult-ring', hud) as unknown as SVGCircleElement).style.strokeDashoffset = String(106.8 * (1 - frac));
  $('#h-combo-wrap', hud).dataset.m = String(m);
  const fever = run.feverOn(now);
  const fill = fever ? Math.max(0, (run.feverUntil - now) / (FEVER.beats * night.beat * (run.charms.has('rain') ? 2 : 1))) : run.fever / FEVER.full;
  $('#h-fever-fill', hud).style.transform = `scaleX(${Math.min(1, fill)})`;
  $('#h-fever', hud).classList.toggle('on', fever);
  $('#h-fever', hud).classList.toggle('ready', !fever && run.fever >= FEVER.full * 0.8);
  $('#h-prog', hud).style.transform = `scaleX(${Math.max(0, Math.min(1, now / night.seconds))})`;
  // record pace: ahead of the best run's score at the same point
  const pace = run.mode === 'endless' && save.bestScore > 0 && run.nightIndex > 1 && (() => {
    const prev = save.bestCurve[run.nightIndex - 2] ?? 0;
    const next = save.bestCurve[run.nightIndex - 1] ?? save.bestScore;
    const k = Math.max(0, Math.min(1, now / night.seconds));
    return run.score > prev + (next - prev) * k;
  })();
  $('#h-pace', hud).classList.toggle('show', Boolean(pace));
}

// ---------------------------------------------------------------- menu
function clearUi(): void {
  closeModal();
  $$('.screen', ui).forEach((s) => s.remove());
}

function menu(): void {
  state = 'menu';
  run = null;
  clearUi();
  hud?.remove();
  hud = null;
  clearTags();
  world.setMode('menu');
  world.clearSpirits();
  world.setStorm(false);
  world.setPhase(1);
  world.setGale(false);
  sfx.playMenu();
  sfx.setAmbience(0.7);
  const day = dayNumber();
  const db = dailyBest(day);
  const streak = liveStreak(day);
  const tips = ['tip_1', 'tip_2', 'tip_3', 'tip_4', 'tip_5'] as const;
  const tip = tips[(save.plays + day) % tips.length];
  const el = h(`<div class="screen menu">
    <div class="menu-logo">
      ${sealSvg()}
      <h1 class="logo"><span>HANA</span><span>KIRI</span></h1>
      <p class="tagline">${L('tagline')}</p>
    </div>
    <div class="menu-main">
      <button class="btn big primary shine" id="m-play"><span class="bi">🌸</span>${L('play')}<kbd>Enter</kbd></button>
      <button class="btn big daily" id="m-daily">
        <span class="bi">🎐</span>
        <span class="bcol"><b>${L('daily_n', { n: day })}</b><small>${db ? L('daily_done', { score: fmtNum(db.score) }) : L('daily_new')}</small></span>
        ${streak ? `<span class="streak">🔥 ${streak}</span>` : ''}
      </button>
      <div class="menu-row">
        <button class="btn glass" id="m-board">🏆 <span>${L('board')}</span></button>
        <button class="btn glass" id="m-howto">📜 <span>${L('howto')}</span></button>
        <button class="btn glass" id="m-blades">🗡️ <span>${L('blades')}</span></button>
        <button class="btn glass icon" id="m-settings" aria-label="${L('settings')}">⚙</button>
      </div>
      ${save.bestScore ? `<p class="menu-best">${L('best')}: <b class="mono">${fmtNum(save.bestScore)}</b> · ${L('best_night')}: <b>${save.bestNight}</b></p>` : ''}
    </div>
    <div class="menu-fox">
      <div class="bubble glass">${L(tip, { n: REGROW_EVERY })}</div>
      ${foxSvg()}
    </div>
    ${isOfficialHost() ? '' : `<div class="unofficial">${L('unofficial')} ${PLAY_URL ? `<a href="${esc(PLAY_URL)}">${L('play_original')}</a>` : ''}</div>`}
  </div>`);
  ui.appendChild(el);
  $('#m-play', el).onclick = () => startRun('endless');
  $('#m-daily', el).onclick = () => startRun('daily');
  $('#m-board', el).onclick = () => openBoard();
  $('#m-howto', el).onclick = () => openHowto();
  $('#m-blades', el).onclick = () => openBlades(applyBlade);
  $('#m-settings', el).onclick = () => openSettings(onSettings);
  $$('.btn', el).forEach((b) => b.addEventListener('pointerenter', () => sfx.hover()));
}

function onSettings(): void {
  sfx.setSound(save.sound);
  sfx.setMusic(save.music);
  world.setQuality(currentQuality());
  if (state === 'menu') {
    const open = modalOpen();
    menu();
    if (open) openSettings(onSettings);
  }
}

// ---------------------------------------------------------------- run flow
function startRun(mode: 'endless' | 'daily'): void {
  sfx.unlock();
  sfx.click();
  clearUi();
  const day = dayNumber();
  const seed = mode === 'daily' ? dailySeed(day) : (Math.random() * 2 ** 32) >>> 0;
  run = new Run(mode, seed, day);
  if (DEV && params.get('night') && mode === 'endless') {
    const target = Math.max(1, Number(params.get('night')));
    while (run.nightIndex < target - 1) {
      run.startNight();
      run.endNight();
    }
    run.stats = [];
  }
  untrusted = 0;
  shownScore = 0;
  lastMult = 1;
  prevBest.night = save.bestNight;
  prevBest.streak = save.streak.count;
  beginRun(modeKey(mode === 'daily', day));
  world.setMode('play');
  showHud();
  nextNight();
}

function phaseFor(level: number): number {
  return Math.min(2, 0.55 + (level - 1) / 5);
}

function nextNight(): void {
  if (!run) return;
  clearUi();
  clearTags();
  twinStroke.clear();
  const night = run.startNight();
  world.clearSpirits();
  world.setPhase(phaseFor(night.level));
  world.setGale(night.omen === 'gale');
  world.setStorm(false);
  world.ghostSight = run.charms.has('eye');
  feverShown = false;
  countShown = -1;
  sfx.feverEnd();
  // new spirit kinds this night (first time the player meets them)
  const kinds = [...new Set(night.notes.map((n) => n.kind))];
  newKinds = kinds.filter((k) => !save.seen.includes(k));
  const lead = newKinds.length ? 2.4 : 1.3;
  nightT0 = sfx.playNight(night, lead);
  sfx.setAmbience(0.35);
  introUntil = 0;
  state = 'play';
  updateLife(true);
  const title = run.mode === 'daily' ? `${L('daily_n', { n: run.day })} · ${L('night', { n: run.nightIndex })}/${DAILY_NIGHTS}` : L('night', { n: run.nightIndex });
  $('#h-night', hud!).textContent = `${run.mode === 'daily' ? `${run.nightIndex}/${DAILY_NIGHTS}` : t('night', { n: run.nightIndex })} · ${t('bpm', { n: night.bpm })}`;
  const om = $('#h-omen', hud!);
  om.textContent = night.omen ? `${OMEN_ICON[night.omen]} ${t(OMEN_NAME[night.omen])}` : '';
  om.classList.toggle('show', Boolean(night.omen));
  const cards = newKinds
    .filter((k) => k !== 'wisp' || !save.tutorialDone)
    .slice(0, 3)
    .map((k) => `<div class="kcard glass"><span class="ki">${KIND_ICON[k]}</span><div><small>${L('new_spirit')}</small><b>${L(KIND_NAME[k])}</b><p>${L(KIND_HINT[k])}</p></div></div>`)
    .join('');
  const omen = night.omen ? `<div class="kcard glass omen"><span class="ki">${OMEN_ICON[night.omen]}</span><div><small>${L('omen')}</small><b>${L(OMEN_NAME[night.omen])}</b><p>${L(OMEN_HINT[night.omen])}</p></div></div>` : '';
  center(`<div class="intro"><div class="intro-night">${title}</div><div class="intro-bpm">${L('bpm', { n: night.bpm })}</div>${cards}${omen}</div>`, 'show');
  introUntil = lead + night.beat * 2;
  if (!save.tutorialDone && run.nightIndex === 1) setTimeout(() => coach(), (lead + night.beat * 3) * 1000);
}

function coach(): void {
  if (!hud || state !== 'play') return;
  const c = h(`<div class="coach glass"><div class="coach-hand">👆</div><p>${L('coach_cut')}</p><small>${L(isTouch ? 'coach_tap' : 'coach_keys')}</small></div>`);
  hud.appendChild(c);
  setTimeout(() => c.classList.add('out'), 5200);
  setTimeout(() => c.remove(), 6000);
}

function nightCleared(): void {
  if (!run) return;
  state = 'clear';
  run.endNight();
  shownScore = run.score;
  if (hud) $('#h-score', hud).textContent = fmtNum(run.score);
  checkpoint(run.nightIndex, run.score);
  for (const k of newKinds) if (!save.seen.includes(k)) save.seen.push(k);
  if (run.nightIndex >= 1 && !save.tutorialDone && run.cur.perfect + run.cur.great + run.cur.good > 4) save.tutorialDone = true;
  persist();
  clearTags();
  world.setStorm(false);
  sfx.feverEnd();
  sfx.nightClear();
  sfx.setAmbience(0.7);
  center('');
  const s = run.cur;
  const acc = run.accuracy(s);
  if (run.mode === 'daily' && run.nightIndex >= DAILY_NIGHTS) {
    setTimeout(() => finishRun(), 900);
    showClearBanner(acc);
    return;
  }
  const offers = run.offerCharms(Math.max(save.bestNight, run.nightIndex));
  const el = h(`<div class="screen clear">
    <div class="panel glass-strong pop">
      <div class="clear-head"><span class="rate">${rating(acc, false)}</span><h2>${L('night_clear', { n: run.nightIndex })}</h2></div>
      <div class="stats">
        <div><small>${L('accuracy')}</small><b class="mono">${Math.round(acc * 100)}%</b></div>
        <div><small>${L('j_perfect')}</small><b class="mono">${s.perfect}/${s.total}</b></div>
        <div><small>${L('max_combo')}</small><b class="mono">${s.maxCombo}</b></div>
        <div><small>${L('score')}</small><b class="mono" id="c-score">0</b></div>
      </div>
      <h3>${L('choose_charm')}</h3>
      <div class="charms">${offers
        .map((id, i) => {
          const c = CHARMS.find((x) => x.id === id)!;
          return `<button class="charm glass" data-c="${id}" style="--d:${i * 90}ms"><span class="ci">${c.icon}</span><b>${L(CHARM_NAME(id))}</b><small>${L(CHARM_DESC(id), { n: charmNumber(id) })}</small><kbd>${i + 1}</kbd></button>`;
        })
        .join('')}</div>
      ${run.charms.size ? `<div class="owned">${[...run.charms].map((id) => `<span title="${esc(t(CHARM_NAME(id)))}">${CHARMS.find((c) => c.id === id)!.icon}</span>`).join('')}</div>` : ''}
    </div>
  </div>`);
  ui.appendChild(el);
  countUp($('#c-score', el), run.score, 900);
  $$('.charm', el).forEach((b) => {
    b.addEventListener('pointerenter', () => sfx.hover());
    b.onclick = () => pickCharm(b.dataset.c as CharmId);
  });
  if (!offers.length) setTimeout(() => nextNight(), 1500);
}

function charmNumber(id: CharmId): number {
  if (id === 'crane') return REGROW_CRANE;
  return (CHARM_VALUES as Record<string, number>)[id] ?? 0;
}

function pickCharm(id: CharmId): void {
  if (!run || state !== 'clear') return;
  sfx.charm();
  run.take(id);
  const b = $(`.charm[data-c="${id}"]`);
  if (b) {
    b.classList.add('picked');
    const r = b.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, 30);
  }
  state = 'intro';
  setTimeout(() => nextNight(), 550);
}

function showClearBanner(acc: number): void {
  banner(`<b>${L('night_clear', { n: run!.nightIndex })}</b> <span>${rating(acc, false)} ${Math.round(acc * 100)}%</span>`, 'big', 1400);
}

// ---------------------------------------------------------------- game over
async function finishRun(): Promise<void> {
  if (!run) return;
  const r = run;
  state = 'over';
  clearTags();
  world.setStorm(false);
  sfx.stopMusic();
  sfx.feverEnd();
  sfx.setAmbience(0.7);
  if (r.over) {
    sfx.gameOver();
    r.endNight();
    // no checkpoint: the failed night was cut short, and the final submit checks it against real time
  }
  for (const k of newKinds) if (!save.seen.includes(k)) save.seen.push(k);
  const tot = r.totals();
  const daily = r.mode === 'daily';
  const nightReached = r.nightIndex;
  const prevScore = save.bestScore;
  let isBest = false;
  let dailyBetter = false;
  const row = r.stats.map((s) => rating(r.accuracy(s), s.failed)).join('');
  if (daily) dailyBetter = recordDaily(r.day, r.score, row);
  else isBest = recordRun(r.score, nightReached, r.curve);
  // unlocks earned by this run
  const newCharms = daily ? [] : CHARMS.filter((c) => c.unlock > prevBest.night && c.unlock <= save.bestNight);
  const newBlades = BLADES.filter((b) => !bladeUnlocked(b.id, prevBest.night, prevBest.streak) && bladeUnlocked(b.id, save.bestNight, save.streak.count));
  const stats = { decisions: r.decisions, rt: r.offsets.slice(-400), untrusted, webdriver: Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver) };
  if (!AUTO) void submitScore(r.score, nightReached, stats);

  // near-miss line
  let near = '';
  if (!daily && !isBest && prevScore > 0 && prevScore - r.score <= prevScore * 0.2) near = L('near_record', { n: fmtNum(prevScore - r.score) });
  else if (r.over) {
    const pct = Math.round(Math.min(1, Math.max(0, gameNow() / r.night.seconds)) * 100);
    near = L('near_progress', { pct, n: nightReached });
  }
  const title = daily ? L('daily_over', { n: r.day }) : r.over ? L('over_title') : L('night_clear', { n: nightReached });
  const judged = tot.perfect + tot.great + tot.good + tot.miss + tot.wrong;
  const perfPct = judged ? Math.round((tot.perfect / judged) * 100) : 0;
  const el = h(`<div class="screen over">
    <div class="panel glass-strong pop">
      ${isBest || dailyBetter ? `<div class="record-burst">${L(isBest ? 'new_record' : 'daily_best')}</div>` : ''}
      <h2>${title}</h2>
      <div class="big-score mono" id="o-score">0</div>
      ${daily ? `<div class="row-emoji">${row}${'▫️'.repeat(Math.max(0, DAILY_NIGHTS - r.stats.length))}</div>` : `<div class="row-emoji">${row}</div>`}
      <div class="stats">
        <div><small>${L(daily ? 'nights_cleared' : 'night_reached')}</small><b class="mono">${daily ? `${r.cleared}/${DAILY_NIGHTS}` : nightReached}</b></div>
        <div><small>${L('max_combo')}</small><b class="mono">${tot.maxCombo}</b></div>
        <div><small>${L('j_perfect')}</small><b class="mono">${perfPct}%</b></div>
        <div><small>${L('k_koi')}</small><b class="mono">${tot.koi}</b></div>
      </div>
      ${near ? `<p class="near">${near}</p>` : ''}
      <p class="rank" id="o-rank"></p>
      <div id="o-unlocks" class="unlocks"></div>
      ${online && !save.nick ? `<form class="name-form" id="o-name"><label>${L('your_name')}</label><div><input maxlength="16" placeholder="${L('name_ph')}" autocomplete="nickname"/><button class="btn small">${L('save_name')}</button></div></form>` : ''}
      <div class="over-btns">
        <button class="btn big primary shine" id="o-again">↻ ${L('one_more')}<kbd>R</kbd></button>
        <div class="menu-row">
          <button class="btn glass" id="o-share">📤 <span>${L('share')}</span></button>
          <button class="btn glass" id="o-board">🏆 <span>${L('board')}</span></button>
          <button class="btn glass" id="o-menu">⌂ <span>${L('menu')}</span></button>
        </div>
      </div>
    </div>
  </div>`);
  hud?.remove();
  hud = null;
  ui.appendChild(el);
  countUp($('#o-score', el), r.score, 1300);
  if (isBest || dailyBetter) {
    setTimeout(() => {
      sfx.record();
      confetti(window.innerWidth / 2, window.innerHeight * 0.3, 110);
      world.flash(0.5);
    }, 700);
  }
  // unlock reveals, one after another
  const reveals = [
    ...newCharms.map((c) => ({ icon: c.icon, label: t('unlock_charm'), name: t(CHARM_NAME(c.id)) })),
    ...newBlades.map((b) => ({ icon: '🗡️', label: t('unlock_blade'), name: t(`b_${b.id}` as never) })),
  ];
  reveals.forEach((u, i) => {
    setTimeout(() => {
      if (!el.isConnected) return;
      const c = h(`<div class="unlock glass"><span class="ui-ic">${esc(u.icon)}</span><div><small>${esc(u.label)}</small><b>${esc(u.name)}</b></div></div>`);
      $('#o-unlocks', el).appendChild(c);
      sfx.reveal();
    }, 1500 + i * 700);
  });
  $('#o-again', el).onclick = () => startRun(r.mode);
  $('#o-menu', el).onclick = () => (sfx.click(), menu());
  $('#o-board', el).onclick = () => openBoard(daily ? r.day : 0);
  $('#o-share', el).onclick = () => void share(r);
  const nf = $('#o-name', el) as HTMLFormElement | null;
  if (nf) {
    nf.onsubmit = (e) => {
      e.preventDefault();
      const v = cleanName(($('input', nf) as HTMLInputElement).value);
      if (!v) return;
      save.nick = v;
      persist();
      nf.innerHTML = `<p class="muted">✓ ${esc(v)}</p>`;
      void flushPending();
    };
  }
  $$('.btn', el).forEach((b) => b.addEventListener('pointerenter', () => sfx.hover()));
  // world rank and the next name to pass
  if (online && r.score > 0) {
    const mode = modeKey(daily, r.day);
    const rank = await rankFor(r.score, mode);
    if (rank && el.isConnected) {
      let line = L('rank', { r: rank });
      const top = await fetchTop(daily ? 'all' : 'week', null, mode, Math.min(50, rank));
      const above = top?.filter((x) => x.score > r.score && !x.mine).pop();
      if (above && rank > 1) line += ` · ${L('near_rank', { n: fmtNum(above.score - r.score + 1), r: rank - 1 })}`;
      $('#o-rank', el).innerHTML = line;
    }
  }
}

async function share(r: Run): Promise<void> {
  sfx.click();
  const text = r.shareText(PLAY_URL || location.href.split('?')[0], fmtNum);
  try {
    if (navigator.share && isTouch) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      floatText(t('copied'), window.innerWidth / 2, window.innerHeight * 0.6, 'good');
    }
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      floatText(t('copied'), window.innerWidth / 2, window.innerHeight * 0.6, 'good');
    } catch {
      /* no clipboard: show it */
      alert(text);
    }
  }
}

// ---------------------------------------------------------------- pause
function pause(): void {
  if (state !== 'play') return;
  state = 'paused';
  sfx.pause();
  const el = h(`<div class="screen pause">
    <div class="panel glass-strong pop small">
      <h2>${L('paused')}</h2>
      <button class="btn big primary" id="p-resume">▶ ${L('resume')}</button>
      <button class="btn glass" id="p-restart">↻ ${L('restart')}</button>
      <button class="btn glass" id="p-settings">⚙ ${L('settings')}</button>
      <button class="btn glass" id="p-quit">⌂ ${L('quit')}</button>
    </div>
  </div>`);
  ui.appendChild(el);
  $('#p-resume', el).onclick = () => resume();
  $('#p-restart', el).onclick = () => {
    sfx.resume();
    const m = run!.mode;
    run = null;
    startRun(m);
  };
  $('#p-settings', el).onclick = () => openSettings(onSettings);
  $('#p-quit', el).onclick = () => {
    sfx.resume();
    menu();
  };
}

function resume(): void {
  if (state !== 'paused') return;
  sfx.click();
  clearUi();
  // short countdown so the player can find the rhythm again
  let n = 3;
  const step = (): void => {
    if (state !== 'paused') return;
    if (n === 0) {
      center('');
      state = 'play';
      sfx.resume();
      return;
    }
    center(`<div class="count">${n}</div>`, 'show');
    n--;
    setTimeout(step, 420);
  };
  step();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'play') pause();
});

// ---------------------------------------------------------------- tags (first-time labels next to new spirits)
const TAG_TEXT: Partial<Record<Kind, string>> = { lantern: 'tag_lantern', arrow: 'tag_arrow', twin: 'tag_twin', oni: 'tag_oni', ghost: 'tag_ghost', koi: 'tag_koi' };
function clearTags(): void {
  tags.forEach((el) => el.remove());
  tags.clear();
}

function updateTags(now: number, night: Night): void {
  if (!run || !hud) return;
  for (const k of newKinds) {
    const key = TAG_TEXT[k];
    if (!key) continue;
    const first = run.notes.find((n) => n.kind === k);
    if (!first) continue;
    const visible = now > first.t - night.approach * 0.85 && now < (first.t2 ?? first.t) + 0.2 && (first.state === 'pending' || first.state === 'cracked');
    let el = tags.get(first.id);
    if (!visible) {
      if (el) el.classList.remove('show');
      continue;
    }
    if (!el) {
      el = h(`<div class="tag ${k}">${L(key as never)}</div>`);
      hud.appendChild(el);
      tags.set(first.id, el);
    }
    const p = world.project(notePos(first, now, night, world.layout, tmpV));
    el.style.transform = `translate(${p.x}px, ${p.y - world.pxRadius() * 1.6}px) translate(-50%, -100%)`;
    el.classList.add('show');
  }
}

// ---------------------------------------------------------------- cutting
const tmpV = new THREE.Vector3();
const JUDGE_KANJI: Record<string, string> = { perfect: '極', great: '良', good: '可', wrong: '逆', golden: '金' };

function isDue(n: LiveNote, now: number): boolean {
  if (n.state !== 'pending' && n.state !== 'cracked') return false;
  if (n.kind === 'koi') return Math.abs(now - n.t) <= (n.dur ?? 1) / 2;
  if (n.kind === 'lantern') return Math.abs(now - n.t) <= 0.11;
  const target = n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t;
  return Math.abs(now - target) <= goodWindow(run?.night.level ?? 99);
}

function angleDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function segHitsCircle(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  let k = l2 > 0 ? ((cx - x0) * dx + (cy - y0) * dy) / l2 : 0;
  k = Math.max(0, Math.min(1, k));
  const px = x0 + dx * k - cx;
  const py = y0 + dy * k - cy;
  return px * px + py * py <= r * r;
}

/** Apply a cut to a note. `angle` = stroke direction (radians, y up), or null for a tap/key without direction. */
function doCut(n: LiveNote, now: number, angle: number | null, stroke: number): void {
  if (!run) return;
  const night = run.night;
  const p = world.project(notePos(n, now, night, world.layout, tmpV));
  if (n.kind === 'lantern') {
    const lost = run.cutLantern(n, now);
    world.lanternFx(n, now);
    sfx.lantern();
    brush.splat(p.x, p.y, 40, '#1a0610', performance.now() / 1000);
    floatText(t('j_lantern'), p.x, p.y - 30, 'bad');
    afterMistake(lost);
    return;
  }
  const tol = night.level >= 8 ? Math.PI / 6 + 0.05 : Math.PI / 4 + 0.08;
  const dirOk = n.kind !== 'arrow' || (angle !== null && n.dir !== undefined && angleDiff(angle, n.dir) <= tol);
  let twinBoth = false;
  if (n.kind === 'twin' && n.pair !== undefined) {
    const partner = run.notes.find((x) => x.id === n.pair);
    twinBoth = Boolean(partner && partner.state === 'cut' && twinStroke.get(partner.id) === stroke);
    twinStroke.set(n.id, stroke);
  }
  const res: HitResult = run.hit(n, now, dirOk, twinBoth);
  if (twinBoth) run.twinBonus(now);
  const a = angle ?? (n.kind === 'arrow' && n.dir !== undefined ? n.dir : Math.PI / 4 + (Math.random() < 0.5 ? 0 : Math.PI / 2));
  n.cutAngle = a;
  n.cutAt = now;
  world.cutFx(n, a, now, res.judge);
  const pnow = performance.now() / 1000;
  if (res.judge === 'wrong') {
    sfx.wrong();
    floatText(`${JUDGE_KANJI.wrong} ${t('j_wrong')}`, p.x, p.y - 30, 'bad');
    return;
  }
  sfx.cut(n.pitch, res.judge);
  brush.splat(p.x, p.y, res.judge === 'perfect' ? 46 : 34, res.judge === 'golden' ? '#ffcf5a' : '#2a0f2e', pnow);
  brush.spark(p.x, p.y, res.judge === 'perfect' || res.judge === 'golden' ? 16 : 8, 1.2);
  if (angle === null) brush.slash(p.x, p.y, a, world.pxRadius() * 1.6, pnow);
  const label = res.judge === 'golden' ? t('j_golden') : t(`j_${res.judge}` as never);
  const early = res.judge !== 'golden' && res.judge !== 'perfect' ? (res.offset < 0 ? ' ·◂' : ' ·▸') : '';
  floatText(`${JUDGE_KANJI[res.judge] ?? ''} ${label}${early}`, p.x, p.y - 34, res.judge);
  floatText(`+${fmtNum(res.points)}`, p.x, p.y + 8, 'pts');
  if (res.judge === 'perfect') world.flash(0.12);
  if (res.judge === 'golden') {
    world.flash(0.6, '#ffe7a0');
    world.shake(0.3);
  }
  if (res.mult > lastMult) {
    sfx.multUp(res.mult);
    banner(`<b class="mono">×${res.mult}</b> ${L('combo')}`, 'mult', 1100);
    if (hud) {
      const m = $('#h-mult', hud);
      m.classList.remove('pop');
      void m.offsetWidth;
      m.classList.add('pop');
    }
  }
  lastMult = res.mult;
  if (hud) {
    const c = $('#h-combo', hud);
    c.classList.remove('bump');
    void c.offsetWidth;
    c.classList.add('bump');
  }
  if (res.regrew) {
    sfx.regrow();
    updateLife(false, false, true);
    banner(`🌸 ${L('regrow')}`, 'soft', 1200);
  }
  if (res.feverStarted) startFever();
}

function startFever(): void {
  sfx.feverStart();
  world.setStorm(true);
  world.flash(0.3, '#ffb3d6');
  world.shake(0.25);
  feverShown = true;
  banner(`<span class="kanji">花吹雪</span><b>${L('fever_x', { x: FEVER.mult })}</b>`, 'fever', 2000);
}

function afterMistake(lost: boolean): void {
  if (!run) return;
  lastMult = 1;
  if (lost) updateLife(false, true);
  else banner(`🦊 ${L('forgiven')}`, 'soft', 1300);
  if (run.over) {
    sfx.duck(2, 0.1);
    overTimer = performance.now() + 900;
  }
}

/** Test one stroke segment (CSS px) against everything due. */
/** `hover`: a mouse stroke, pressed or not. A mouse slices spirits just by moving, so it never breaks
 *  sacred lanterns: moving it around, with or without a button held, is never punished. */
function slashSegment(x0: number, y0: number, x1: number, y1: number, now: number, tap: boolean, hover = false): void {
  if (!run || state !== 'play') return;
  const night = run.night;
  const R = world.pxRadius() * 1.25 * (run.charms.has('blade') ? 1 + CHARM_VALUES.blade / 100 : 1);
  const ang = strokeAngle();
  for (const n of run.notes) {
    if (!isDue(n, now)) continue;
    if (hover && n.kind === 'lantern') continue;
    const p = world.project(notePos(n, now, night, world.layout, tmpV));
    const r = n.kind === 'lantern' ? R * 0.8 : n.kind === 'koi' ? R * 1.4 : R;
    const hit = tap ? Math.hypot(x1 - p.x, y1 - p.y) <= r : segHitsCircle(x0, y0, x1, y1, p.x, p.y, r);
    if (!hit) continue;
    doCut(n, now, tap ? null : ang, strokeId);
  }
}

// ---------------------------------------------------------------- input
let down = false;
let lastX = 0;
let lastY = 0;
const recent: { x: number; y: number; t: number }[] = [];
let airT = 0;

function strokeAngle(): number {
  const n = recent.length;
  if (n < 2) return 0;
  const b = recent[n - 1];
  let a = recent[0];
  for (let i = n - 2; i >= 0; i--) {
    a = recent[i];
    if (b.t - a.t > 0.06) break;
  }
  return Math.atan2(-(b.y - a.y), b.x - a.x);
}

brushCanvas.addEventListener('pointerdown', (e) => {
  if (!e.isTrusted) untrusted++;
  if (state !== 'play') return;
  down = true;
  strokeId++;
  lastX = e.clientX;
  lastY = e.clientY;
  recent.length = 0;
  recent.push({ x: e.clientX, y: e.clientY, t: performance.now() / 1000 });
  brushCanvas.setPointerCapture(e.pointerId);
  brush.add(e.clientX, e.clientY, performance.now() / 1000);
  slashSegment(e.clientX, e.clientY, e.clientX, e.clientY, gameNow(), true, e.pointerType === 'mouse');
});

let hoverT = 0;
brushCanvas.addEventListener('pointermove', (e) => {
  if (!e.isTrusted) untrusted++;
  if (state !== 'play') return;
  if (!down) {
    // A mouse slices just by moving over a spirit: holding a button while aiming is hard work.
    if (e.pointerType !== 'mouse') return;
    const pt = performance.now() / 1000;
    if (pt - hoverT > 0.15) {
      // a pause ends the hover "stroke" (twins must be taken in one motion)
      strokeId++;
      recent.length = 0;
      brush.lift();
      lastX = e.clientX;
      lastY = e.clientY;
    }
    hoverT = pt;
    const now = gameNow();
    const evs = (e.getCoalescedEvents?.() ?? [e]) as PointerEvent[];
    for (const ev of evs.length ? evs : [e]) {
      const x = ev.clientX;
      const y = ev.clientY;
      recent.push({ x, y, t: pt });
      if (recent.length > 12) recent.shift();
      // the blade trail shows only while the mouse moves briskly, not while it rests
      if (Math.hypot(x - lastX, y - lastY) > 4) brush.add(x, y, pt);
      slashSegment(lastX, lastY, x, y, now, false, true);
      lastX = x;
      lastY = y;
    }
    return;
  }
  const evs = (e.getCoalescedEvents?.() ?? [e]) as PointerEvent[];
  const now = gameNow();
  for (const ev of evs.length ? evs : [e]) {
    const x = ev.clientX;
    const y = ev.clientY;
    const pt = performance.now() / 1000;
    recent.push({ x, y, t: pt });
    if (recent.length > 12) recent.shift();
    brush.add(x, y, pt);
    slashSegment(lastX, lastY, x, y, now, false, e.pointerType === 'mouse');
    const sp = Math.hypot(x - lastX, y - lastY);
    if (sp > 40 && pt - airT > 0.18) {
      airT = pt;
      sfx.air();
    }
    lastX = x;
    lastY = y;
  }
});

const endStroke = (): void => {
  down = false;
  brush.lift();
};
brushCanvas.addEventListener('pointerup', endStroke);
brushCanvas.addEventListener('pointercancel', endStroke);

const KEY_DIR: Record<string, number> = {
  ArrowRight: 0, KeyD: 0, ArrowUp: Math.PI / 2, KeyW: Math.PI / 2, ArrowLeft: Math.PI, KeyA: Math.PI, ArrowDown: -Math.PI / 2, KeyS: -Math.PI / 2,
};
const KEY_CUT = new Set(['Space', 'KeyJ', 'KeyF', 'KeyK', 'KeyX', 'KeyZ']);

/** Keyboard cut: takes the nearest due thing (twins fall together). */
function keyCut(dir: number | null): void {
  if (!run || state !== 'play') return;
  const now = gameNow();
  const due = run.notes.filter((n) => isDue(n, now));
  if (!due.length) return;
  const tgt = (n: LiveNote): number => (n.kind === 'koi' ? now : n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t);
  due.sort((a, b) => Math.abs(now - tgt(a)) - Math.abs(now - tgt(b)));
  const first = due[0];
  strokeId++;
  const group = due.filter((n) => n === first || (first.kind === 'twin' && n.id === first.pair));
  for (const n of group) {
    let a = dir;
    // A diagonal arrow accepts either of its two keys.
    if (dir !== null && n.kind === 'arrow' && n.dir !== undefined && angleDiff(dir, n.dir) <= Math.PI / 4 + 0.05) a = n.dir;
    doCut(n, now, a, strokeId);
    const p = world.project(notePos(n, now, run.night, world.layout, tmpV));
    brush.slash(p.x, p.y, a ?? Math.PI / 4, world.pxRadius() * 1.8, performance.now() / 1000);
  }
}

window.addEventListener('keydown', (e) => {
  if (!e.isTrusted) untrusted++;
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT') return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (modalOpen()) closeModal();
    else if (state === 'play') pause();
    else if (state === 'paused') resume();
    return;
  }
  if (state === 'play') {
    if (e.repeat) return;
    if (KEY_DIR[e.code] !== undefined) {
      e.preventDefault();
      keyCut(KEY_DIR[e.code]);
    } else if (KEY_CUT.has(e.code)) {
      e.preventDefault();
      keyCut(null);
    }
    return;
  }
  if (modalOpen()) return;
  if (state === 'menu' && e.code === 'Enter') startRun('endless');
  else if (state === 'over' && (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    startRun(run?.mode ?? 'endless');
  } else if (state === 'clear' && /^Digit[1-3]$/.test(e.code)) {
    const b = $$('.charm')[Number(e.code.slice(5)) - 1];
    if (b) pickCharm(b.dataset.c as CharmId);
  }
});

// Unlock audio on the very first gesture anywhere (menu music starts).
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true, capture: true });
window.addEventListener('keydown', () => sfx.unlock(), { once: true, capture: true });

// ---------------------------------------------------------------- game tick
function tickGame(now: number): void {
  if (!run) return;
  const night = run.night;
  // count-in: 3, 2, 1, cut!
  const beatIdx = Math.floor(now / night.beat);
  if (beatIdx >= 0 && beatIdx < 4 && beatIdx !== countShown) {
    countShown = beatIdx;
    const txt = ['3', '2', '1', `<span class="kanji">斬</span> ${L('count_go')}`][beatIdx];
    center(`<div class="count ${beatIdx === 3 ? 'go' : ''}">${txt}</div>`, 'show');
  } else if (beatIdx >= 4 && countShown < 4) {
    countShown = 4;
    center('');
  } else if (now < 0 && introUntil > 0 && now > -0.25 && countShown < 0) {
    // intro card fades just before the count-in
    const c = hud && $('#h-center', hud);
    if (c) c.classList.add('fade');
  }

  // autoplay (dev only): cut everything on the beat
  if (AUTO) {
    for (const n of run.notes) {
      if (n.state !== 'pending' && n.state !== 'cracked') continue;
      if (n.kind === 'lantern') continue;
      // judged at the exact target time so a throttled tab still plays perfectly
      // (a loop, so an oni whose two beats both passed in one long frame gets both cuts)
      for (let guard = 0; guard < 2 && (n.state === 'pending' || n.state === 'cracked'); guard++) {
        const tg = n.kind === 'koi' ? n.t : n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t;
        if (now < tg - 0.012) break;
        strokeId++;
        const pair = n.kind === 'twin' ? run.notes.find((x) => x.id === n.pair) : undefined;
        doCut(n, tg, n.dir ?? 0, strokeId);
        if (pair && pair.state === 'pending') doCut(pair, tg, 0, strokeId);
      }
    }
  }

  // misses and passing lanterns
  for (const n of run.notes) {
    if (n.state === 'pending' || n.state === 'cracked') {
      if (n.kind === 'lantern') {
        if (now > n.t + 0.2) n.state = 'passed';
        continue;
      }
      if (n.kind === 'koi') {
        if (now > n.t + (n.dur ?? 1) / 2) run.miss(n);
        continue;
      }
      const target = n.state === 'cracked' && n.t2 !== undefined ? n.t2 : n.t;
      if (now > target + goodWindow(night.level)) {
        const lost = run.miss(n);
        world.missFx(n);
        sfx.miss();
        const p = world.project(notePos(n, now, night, world.layout, tmpV));
        floatText(`失 ${t('j_miss')}`, p.x, p.y - 30, 'bad');
        afterMistake(lost);
        if (run.over) break;
      }
    }
  }
  // koi sparkle cue
  for (const n of run.notes) if (n.kind === 'koi' && n.state === 'pending' && !n.cutAt && now > n.t - (n.dur ?? 1) / 2 && now < n.t - (n.dur ?? 1) / 2 + 0.05) {
    sfx.koiAppear();
    n.cutAt = -1;
  }
  // fever end
  if (feverShown && !run.feverOn(now)) {
    feverShown = false;
    world.setStorm(false);
    sfx.feverEnd();
  }
  updateTags(now, night);
  updateHud(now);
  if (run.over) {
    if (overTimer && performance.now() > overTimer) {
      overTimer = 0;
      void finishRun();
    }
    return;
  }
  if (now > night.seconds + 0.5) nightCleared();
}

// ---------------------------------------------------------------- quality monitor
const frameTimes: number[] = [];
let qCooldown = 0;
function monitor(dt: number): void {
  if (save.quality !== 'auto' || document.hidden) return;
  frameTimes.push(dt);
  if (frameTimes.length < 90) return;
  const sorted = [...frameTimes].sort((a, b) => a - b);
  frameTimes.length = 0;
  const med = sorted[45];
  if (performance.now() < qCooldown) return;
  if (med > 0.021 && autoQ !== 'low') {
    autoQ = autoQ === 'high' ? 'medium' : 'low';
    world.setQuality(autoQ);
    qCooldown = performance.now() + 3000;
  }
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(ts: number): void {
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
  last = ts;
  let game: { now: number; notes: LiveNote[]; night: Night } | null = null;
  if (run && (state === 'play' || state === 'paused' || state === 'clear' || state === 'intro' || state === 'over')) {
    const now = state === 'play' ? gameNow() : state === 'paused' ? gameNow() : gameNow();
    if (state === 'play') tickGame(now);
    if (state !== 'over') game = { now, notes: run.notes, night: run.night };
  }
  world.update(state === 'paused' ? 0 : dt, game);
  brush.update(ts / 1000, dt);
  monitor(dt);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
void flushPending();
requestAnimationFrame((t0) => {
  last = t0;
  requestAnimationFrame(frame);
  setTimeout(() => {
    $('#boot').classList.add('done');
    setTimeout(() => $('#boot').remove(), 900);
  }, 250);
});
menu();

if (DEV) (window as unknown as Record<string, unknown>).__hk = { get run() { return run; }, world, sfx, save, startRun, menu, get state() { return state; }, fail() { if (!run) return; run.petals = 1; (run as unknown as { losePetal(): boolean }).losePetal(); afterMistake(true); } };
