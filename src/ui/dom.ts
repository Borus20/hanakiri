import { fmtNum, t, type Key } from '../i18n';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T =>
  root.querySelector(sel) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  [...root.querySelectorAll(sel)] as T[];

export function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

/** Translated + HTML-escaped. */
export function L(key: Key, params: Record<string, string | number> = {}): string {
  return esc(t(key, params));
}

export function h(html: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
}

/** Animate a number counting up inside an element. */
export function countUp(
  el: HTMLElement,
  to: number,
  ms = 900,
  fmt: (n: number) => string = (n) => fmtNum(n),
): void {
  const start = performance.now();

  const step = (now: number): void => {
    const k = Math.min(1, (now - start) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(to * e));
    if (k < 1) requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
}

/** Burst of sakura-petal confetti from a point (pure DOM/CSS, cleaned up after). */
export function confetti(
  x: number,
  y: number,
  n = 60,
  colors = ['#ff8ac0', '#ffd6e8', '#ffffff', '#ffb3d1', '#ffd77a'],
): void {
  const layer = document.getElementById('fx')!;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'confetti petal';
    const a = Math.random() * Math.PI * 2;
    const v = 120 + Math.random() * 380;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', `${Math.cos(a) * v}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * v - 200}px`);
    p.style.setProperty('--r', `${(Math.random() - 0.5) * 900}deg`);
    p.style.animationDuration = `${0.9 + Math.random() * 0.9}s`;
    layer.appendChild(p);
    setTimeout(() => p.remove(), 2000);
  }
}

/** Floating text that rises and fades (credits earned, combo pops). */
export function floatText(text: string, x: number, y: number, cls = ''): void {
  const layer = document.getElementById('fx')!;
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1600);
}
