/**
 * Official addresses of the game. Nothing to edit here: they come from two build settings
 * (GitHub: Settings -> Secrets and variables -> Actions -> Variables).
 *
 *   VITE_PLAY_URL   where the game is played, e.g. https://example.com/hanakiri/
 *   VITE_REPO_URL   the repository, e.g. https://github.com/<user>/hanakiri
 *
 * If the game is served from any other host (a re-upload, a clone site), it shows a permanent
 * "Unofficial copy, play the original" banner linking to PLAY_URL and refuses to talk to the
 * world leaderboard, so copies can't pollute or piggyback on it.
 */
function address(v: unknown): string {
  try {
    const u = new URL(String(v ?? '').trim());
    return u.protocol === 'https:' ? u.href.replace(/\/*$/, '/') : '';
  } catch {
    return '';
  }
}

export const PLAY_URL = address(import.meta.env.VITE_PLAY_URL);
export const REPO_URL = address(import.meta.env.VITE_REPO_URL).replace(/\/$/, '');

/** Hosts where the game is official (subdomains such as www count too). Local development hosts are always allowed. */
export const OFFICIAL_HOSTS: string[] = [
  ...(PLAY_URL ? [new URL(PLAY_URL).hostname.replace(/^www\./, '')] : []),
  // 'html-classic.itch.zone', // itch.io embeds
];

export function isOfficialHost(host = location.hostname): boolean {
  if (!OFFICIAL_HOSTS.length) return true; // not configured yet: don't nag
  if (host === 'localhost' || host === '127.0.0.1' || host === '' || host.endsWith('.localhost')) return true;
  return OFFICIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}
