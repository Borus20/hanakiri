/**
 * 2D illustrations drawn as inline SVG: Kohaku the fox (the grove's guide), the red seal of the
 * logo, the five-petal life flower and small icons. All original, all vector.
 */

export function foxSvg(cls = ''): string {
  return `<svg class="fox ${cls}" viewBox="0 0 220 230" aria-hidden="true">
  <defs>
    <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb04a"/><stop offset="1" stop-color="#f0642a"/></linearGradient>
    <linearGradient id="furD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a3c"/><stop offset="1" stop-color="#c8461e"/></linearGradient>
    <radialGradient id="eye" cx="0.45" cy="0.4" r="0.6"><stop offset="0" stop-color="#ffd76a"/><stop offset="0.6" stop-color="#e88a1a"/><stop offset="1" stop-color="#7a3a10"/></radialGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd6ea" stop-opacity="0.9"/><stop offset="1" stop-color="#ffd6ea" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="110" cy="120" r="105" fill="url(#glow)" class="fox-aura"/>
  <g class="fox-tail">
    <path d="M150 200 C210 190 215 120 185 95 C200 135 175 165 140 170 Z" fill="url(#furD)"/>
    <path d="M185 95 C205 110 206 135 196 150 C192 128 186 112 172 104 Z" fill="#fff7f0"/>
  </g>
  <path d="M62 228 C58 180 80 160 110 160 C140 160 162 180 158 228 Z" fill="url(#fur)"/>
  <path d="M90 228 C88 196 98 178 110 178 C122 178 132 196 130 228 Z" fill="#fff7f0"/>
  <path d="M84 176 Q110 194 136 176" stroke="#d81e3a" stroke-width="6" fill="none" stroke-linecap="round"/>
  <circle cx="110" cy="192" r="9" fill="#ffd24a" stroke="#b07a10" stroke-width="2"/>
  <path d="M104 194 h12" stroke="#7a4a08" stroke-width="2"/>
  <g class="fox-head">
    <path d="M52 26 L80 74 L46 86 Z" fill="url(#furD)"/>
    <path d="M56 40 L74 72 L52 78 Z" fill="#ffb3c8"/>
    <path d="M52 26 L60 40 L50 44 Z" fill="#3a1a14"/>
    <path d="M168 26 L140 74 L174 86 Z" fill="url(#furD)"/>
    <path d="M164 40 L146 72 L168 78 Z" fill="#ffb3c8"/>
    <path d="M168 26 L160 40 L170 44 Z" fill="#3a1a14"/>
    <path d="M110 58 C160 58 182 92 180 118 C186 124 190 132 184 138 C176 160 146 172 110 172 C74 172 44 160 36 138 C30 132 34 124 40 118 C38 92 60 58 110 58 Z" fill="url(#fur)"/>
    <path d="M110 112 C128 112 150 124 160 140 C146 160 128 166 110 166 C92 166 74 160 60 140 C70 124 92 112 110 112 Z" fill="#fff7f0"/>
    <path d="M110 68 C104 78 104 88 110 96 C116 88 116 78 110 68 Z" fill="#d81e3a"/>
    <path d="M96 76 C92 80 92 84 94 88" stroke="#d81e3a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M124 76 C128 80 128 84 126 88" stroke="#d81e3a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g class="fox-eyes">
      <ellipse cx="80" cy="116" rx="13" ry="15" fill="url(#eye)"/>
      <ellipse cx="140" cy="116" rx="13" ry="15" fill="url(#eye)"/>
      <ellipse cx="81" cy="118" rx="5" ry="9" fill="#2a1208"/>
      <ellipse cx="139" cy="118" rx="5" ry="9" fill="#2a1208"/>
      <circle cx="76" cy="110" r="4.5" fill="#fff"/>
      <circle cx="136" cy="110" r="4.5" fill="#fff"/>
      <circle cx="85" cy="124" r="2" fill="#fff" opacity="0.8"/>
      <circle cx="145" cy="124" r="2" fill="#fff" opacity="0.8"/>
      <path d="M64 100 Q80 92 94 100" stroke="#3a1a14" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M126 100 Q140 92 156 100" stroke="#3a1a14" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
    <ellipse cx="62" cy="140" rx="11" ry="6" fill="#ff8aa8" opacity="0.55"/>
    <ellipse cx="158" cy="140" rx="11" ry="6" fill="#ff8aa8" opacity="0.55"/>
    <path d="M104 132 Q110 128 116 132 Q110 140 104 132 Z" fill="#2a1208"/>
    <path d="M100 144 Q105 149 110 144 Q115 149 120 144" stroke="#2a1208" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </g>
</svg>`;
}

/** Red hanko-style seal with the game's kanji. */
export function sealSvg(): string {
  return `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true">
    <defs><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3"/></filter></defs>
    <g filter="url(#rough)">
      <rect x="6" y="6" width="88" height="88" rx="10" fill="#d81e3a"/>
      <rect x="13" y="13" width="74" height="74" rx="6" fill="none" stroke="#fff3f0" stroke-width="3"/>
      <text x="50" y="47" text-anchor="middle" font-size="34" fill="#fff3f0" font-family="'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP','Noto Serif CJK JP','Songti SC',serif" font-weight="700">花</text>
      <text x="50" y="82" text-anchor="middle" font-size="34" fill="#fff3f0" font-family="'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP','Noto Serif CJK JP','Songti SC',serif" font-weight="700">斬</text>
    </g>
  </svg>`;
}

/** The five-petal life flower. Petals with index >= alive are drawn as fallen. */
export function lifeFlower(alive: number, total = 5): string {
  let petals = '';
  for (let i = 0; i < total; i++) {
    const a = (i / total) * 360;
    petals += `<path class="lp ${i < alive ? 'on' : 'off'}" data-i="${i}" transform="rotate(${a} 50 50)" d="M50 50 C36 40 36 16 46 10 L50 16 L54 10 C64 16 64 40 50 50 Z"/>`;
  }
  return `<svg class="life" viewBox="0 0 100 100" aria-hidden="true">${petals}<circle cx="50" cy="50" r="6" fill="#ffd24a"/></svg>`;
}

export function petalIcon(): string {
  return `<svg class="pi" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18 C3 13 3 5 7.5 2 L10 4.5 L12.5 2 C17 5 17 13 10 18 Z" fill="currentColor"/></svg>`;
}
