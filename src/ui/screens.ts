import { sfx } from '../audio';
import {
  BLADES,
  CHARMS,
  CHARM_DESC,
  CHARM_NAME,
  CHARM_VALUES,
  DAILY_NIGHTS,
  DIR_BONUS,
  ENDLESS_FROM,
  FEVER,
  GOLDEN_POINTS,
  INK_MULT,
  KIND_HINT,
  KIND_ICON,
  KIND_NAME,
  MAX_PETALS,
  MULT_AT,
  OMENS,
  OMEN_HINT,
  OMEN_ICON,
  OMEN_NAME,
  POINTS,
  REGROW_CRANE,
  REGROW_EVERY,
  TWIN_BONUS,
  UNLOCKS,
  WINDOW,
  goodWindow,
  BPM_START,
  BPM_STEP,
  BPM_MAX,
  BEATS_PER_NIGHT,
  dayNumber,
  type CharmId,
} from '../game/data';
import { bladeUnlocked } from '../game/session';
import { LANGS, detectLang, fmtNum, lang, setLang, t } from '../i18n';
import { countryName, flag } from '../net/country';
import { fetchTop, modeKey, myCountry, online, type Entry, type Period } from '../net/leaderboard';
import { persist, save } from '../save';
import { $, $$, L, esc, h } from './dom';

export function applyLanguage(code: string | null): void {
  setLang(detectLang(code));
}

let current: HTMLElement | null = null;

export function modalOpen(): boolean {
  return Boolean(current?.isConnected);
}

export function closeModal(): void {
  current?.remove();
  current = null;
}

function modal(inner: string, cls = ''): HTMLElement {
  closeModal();
  const el = h(
    `<div class="modal-back top"><div class="modal glass-strong ${cls}"><button class="x" aria-label="close">✕</button>${inner}</div></div>`,
  );
  document.getElementById('ui')!.appendChild(el);
  el.addEventListener('click', (e) => {
    if (e.target === el) closeModal();
  });
  $('.x', el).onclick = () => (sfx.click(), closeModal());
  current = el;
  sfx.click();
  return el;
}

const charmNum = (id: CharmId): number =>
  id === 'crane' ? REGROW_CRANE : ((CHARM_VALUES as Record<string, number>)[id] ?? 0);

// how to play (built from the game constants)
export function openHowto(): void {
  const sec = (title: string, body: string): string => `<section><h3>${title}</h3>${body}</section>`;
  const kinds = UNLOCKS.map(
    (u) =>
      `<li><span class="ri">${KIND_ICON[u.kind]}</span><div><span class="tag-s">${L('from_night', { n: u.night })}</span><b>${L(KIND_NAME[u.kind])}</b><small>${L(KIND_HINT[u.kind])}</small></div></li>`,
  ).join('');
  const charms = CHARMS.map(
    (c) =>
      `<li><span class="ri">${c.icon}</span><div>${c.unlock ? `<span class="tag-s">${L('b_lock_night', { n: c.unlock })}</span>` : ''}<b>${L(CHARM_NAME(c.id))}</b><small>${L(CHARM_DESC(c.id), { n: charmNum(c.id) })}</small></div></li>`,
  ).join('');
  const omens = OMENS.map(
    (o) =>
      `<li><span class="ri">${OMEN_ICON[o]}</span><div><b>${L(OMEN_NAME[o])}</b><small>${L(OMEN_HINT[o])}</small></div></li>`,
  ).join('');

  const keys: [string, string][] = [
    [L('k_mouse'), L('k_swipe')],
    ['Space / J / F', L('k_cutkey')],
    ['← ↑ → ↓ / WASD', L('k_arrowkey')],
    ['Esc / P', L('paused')],
    ['R / Enter', L('one_more')],
  ];

  const mults = MULT_AT.map((c, i) => `×${i + 1}: ${c}+`).join(' · ');
  const body = [
    sec(L('g_goal_t'), `<p>${L('g_goal')}</p>`),
    sec(
      L('g_cut_t'),
      `<p>${L('g_cut')}</p>
      <table class="pay"><thead><tr><th></th><th>±ms</th><th>${L('g_base')}</th></tr></thead><tbody>
      <tr><td>極 ${L('j_perfect')}</td><td class="mono">${Math.round(WINDOW.perfect * 1000)}</td><td class="mono">${POINTS.perfect}</td></tr>
      <tr><td>良 ${L('j_great')}</td><td class="mono">${Math.round(WINDOW.great * 1000)}</td><td class="mono">${POINTS.great}</td></tr>
      <tr><td>可 ${L('j_good')}</td><td class="mono">${Math.round(WINDOW.good * 1000)}–${Math.round(goodWindow(1) * 1000)}</td><td class="mono">${POINTS.good}</td></tr></tbody></table>`,
    ),
    sec(L('g_spirits_t'), `<ul class="rules">${kinds}</ul>`),
    sec(
      L('g_score_t'),
      `<ul class="bul">
      <li>🔥 ${L('g_combo', { list: mults })}</li>
      <li>➶ ${L('g_arrow', { pct: DIR_BONUS * 100 })}</li>
      <li>♊ ${L('g_twin', { n: TWIN_BONUS })}</li>
      <li>🐟 ${L('g_koi', { n: GOLDEN_POINTS })}</li>
      <li>🌸 ${L('g_storm', { p: FEVER.perfect, g: FEVER.great, x: FEVER.mult, beats: FEVER.beats })}</li></ul>`,
    ),
    sec(
      L('g_petals_t'),
      `<ul class="bul"><li>🌸 ${L('g_petals', { n: MAX_PETALS })}</li><li>🌱 ${L('g_regrow', { n: REGROW_EVERY })}</li><li>↺ ${L('g_wrong')}</li></ul>`,
    ),
    sec(
      L('g_nights_t'),
      `<p>${L('g_nights', { beats: BEATS_PER_NIGHT, bpm: BPM_START, step: BPM_STEP, max: BPM_MAX })}</p>`,
    ),
    sec(
      L('g_charms_t'),
      `<p>${L('g_charms', { ink: Math.round((INK_MULT - 1) * 100) })}</p><ul class="rules">${charms}</ul>`,
    ),
    sec(L('g_omens_t'), `<p>${L('g_omens', { n: ENDLESS_FROM })}</p><ul class="rules">${omens}</ul>`),
    sec(L('g_daily_t'), `<p>${L('g_daily', { n: DAILY_NIGHTS })}</p>`),
    sec(
      L('g_controls_t'),
      `<table class="keys">${keys.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}</table>`,
    ),
  ].join('');
  modal(`<h2>${L('howto')}</h2><div class="howto">${body}</div>`, 'wide');
}

// leaderboard
export function openBoard(dailyDay = 0): void {
  let period: Period = 'week';
  let country = false;
  let daily = dailyDay > 0;
  const day = dailyDay || dayNumber();
  const el = modal(`<h2>${L('board')}</h2>
    <div class="seg"><button data-m="e" class="${daily ? '' : 'on'}">🌸 ${L('lb_endless')}</button><button data-m="d" class="${daily ? 'on' : ''}">🎐 ${L('lb_daily')}</button></div>
    <div class="seg" id="lb-period"><button data-p="week" class="on">${L('lb_week')}</button><button data-p="all">${L('lb_all')}</button></div>
    ${online ? `<div class="seg"><button data-c="0" class="on">🌍 ${L('lb_world')}</button><button data-c="1">${flag(myCountry())} ${L('lb_country')}</button></div>` : ''}
    <div id="lb-list" class="lb"></div>
    <p class="muted small" id="lb-note"></p>`);

  const load = async (): Promise<void> => {
    const list = $('#lb-list', el);
    $('#lb-period', el).style.display = daily ? 'none' : '';
    $('#lb-note', el).textContent = daily ? '' : t('lb_reset');
    list.innerHTML = '<div class="spinner"></div>';
    const c = country ? myCountry() : null;
    const rows: Entry[] | null = await fetchTop(period, c, modeKey(daily, day));
    if (!list.isConnected) return;
    if (!rows) {
      const local = daily
        ? save.dailies
            .filter((d) => d.num === day)
            .map((d) => ({
              name: save.nick || '—',
              score: d.score,
              night: [...d.row].filter((c) => c !== '🥀' && c !== '▫' && c !== '\uFE0F').length,
              mine: true,
            }))
        : save.runs
            .filter((r) => r.score > 0)
            .map((r) => ({ name: r.name, score: r.score, night: r.night, mine: true }));
      list.innerHTML = `<p class="muted small">${L('lb_offline')}</p>${table(local)}`;
      return;
    }
    list.innerHTML = rows.length ? table(rows) : `<p class="muted">${L('lb_empty')}</p>`;
  };

  const table = (rows: Entry[]): string =>
    rows.length
      ? `<ol>${rows
          .map(
            (r, i) =>
              `<li class="${r.mine ? 'me' : ''} ${i < 3 ? `top${i + 1}` : ''}"><span class="pos">${i + 1}</span><span class="nm">${flag(r.country)} ${esc(r.name)}${r.mine ? ` <em>${L('lb_you')}</em>` : ''}</span><span class="sh">${daily ? `🎐 ${r.night}/${DAILY_NIGHTS}` : L('night', { n: r.night })}</span><b class="mono">${fmtNum(r.score)}</b></li>`,
          )
          .join('')}</ol>`
      : `<p class="muted">${L('lb_empty')}</p>`;

  $$('[data-m]', el).forEach((b) => {
    b.onclick = () => {
      daily = b.dataset.m === 'd';
      $$('[data-m]', el).forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
      void load();
    };
  });
  $$('[data-p]', el).forEach((b) => {
    b.onclick = () => {
      period = b.dataset.p as Period;
      $$('[data-p]', el).forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
      void load();
    };
  });
  $$('[data-c]', el).forEach((b) => {
    b.onclick = () => {
      country = b.dataset.c === '1';
      $$('[data-c]', el).forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
      void load();
    };
  });
  const cc = myCountry();
  if (cc) $$('[data-c="1"]', el).forEach((b) => (b.title = countryName(cc, lang().code)));
  void load();
}

// settings
export function openSettings(onChange: () => void): void {
  const toggle = (id: string, label: string, on: boolean): string =>
    `<div class="set-row"><span>${label}</span><button id="${id}" class="switch ${on ? 'on' : ''}" aria-pressed="${on}"><i></i><em>${on ? L('on') : L('off')}</em></button></div>`;
  const el = modal(`<h2>${L('settings')}</h2>
    ${toggle('s-sound', L('sound'), save.sound)}
    ${toggle('s-music', L('music'), save.music)}
    <div class="set-row"><span>${L('quality')}</span><div class="seg small">${(
      ['auto', 'high', 'medium', 'low'] as const
    )
      .map((q) => `<button data-q="${q}" class="${save.quality === q ? 'on' : ''}">${L(`q_${q}`)}</button>`)
      .join('')}</div></div>
    <h3>${L('language')}</h3>
    <div class="langs">${LANGS.map((l) => `<button data-l="${l.code}" class="${lang().code === l.code ? 'on' : ''}">${l.native}</button>`).join('')}</div>
    <p class="muted small credits">${L('credits')}</p>`);
  $('#s-sound', el).onclick = () => {
    save.sound = !save.sound;
    persist();
    onChange();
    openSettings(onChange);
  };
  $('#s-music', el).onclick = () => {
    save.music = !save.music;
    persist();
    onChange();
    openSettings(onChange);
  };
  $$('[data-q]', el).forEach((b) => {
    b.onclick = () => {
      save.quality = b.dataset.q as typeof save.quality;
      persist();
      onChange();
      openSettings(onChange);
    };
  });
  $$('[data-l]', el).forEach((b) => {
    b.onclick = () => {
      save.lang = b.dataset.l!;
      persist();
      setLang(save.lang);
      onChange();
      openSettings(onChange);
    };
  });
}

// blades (cosmetic trails)
export function openBlades(onChange: () => void): void {
  const el = modal(`<h2>${L('blades')}</h2>
    <div class="blades">${BLADES.map((b) => {
      const open = bladeUnlocked(b.id, save.bestNight, save.streak.count);
      const on = save.blade === b.id;
      const lock =
        b.streak !== undefined ? L('b_lock_streak', { n: b.streak }) : L('b_lock_night', { n: b.night ?? 0 });
      return `<button class="blade glass ${on ? 'on' : ''} ${open ? '' : 'locked'}" data-b="${b.id}" ${open ? '' : 'disabled'}>
        <span class="swatch" style="--c0:${b.colors[0]};--c1:${b.colors[1]};--c2:${b.colors[2]}"></span>
        <b>${L(`b_${b.id}`)}</b><small>${open ? (on ? L('equipped') : L('equip')) : `🔒 ${lock}`}</small></button>`;
    }).join('')}</div>`);
  $$('[data-b]', el).forEach((b) => {
    b.onclick = () => {
      save.blade = b.dataset.b as typeof save.blade;
      persist();
      onChange();
      sfx.charm();
      openBlades(onChange);
    };
  });
}
