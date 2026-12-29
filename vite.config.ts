import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Link previews and the canonical address need the full public URL, so they are added once VITE_PLAY_URL is set. */
function siteMeta(env: Record<string, string>): Plugin {
  const raw = (env.VITE_PLAY_URL ?? '').trim();
  let play = '';
  if (raw) {
    // a typo here would mark the real site as an unofficial copy, so stop the build instead
    if (!/^https:\/\/[^\s/]+\.[^\s/]+(\/[^\s?#]*)?$/.test(raw))
      throw new Error(`VITE_PLAY_URL must look like https://example.com/hanakiri/ (got "${raw}")`);
    play = raw.replace(/\/*$/, '/');
  }
  return {
    name: 'site-meta',
    transformIndexHtml(html) {
      if (!play) return html;
      return {
        html,
        tags: [
          { tag: 'link', attrs: { rel: 'canonical', href: play }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:url', content: play }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image', content: `${play}og.jpg` }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image:height', content: '630' }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
        ],
      };
    },
  };
}

// Relative base so the build works on a custom domain, GitHub Pages, itch.io and any static host.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [siteMeta(loadEnv(mode, __dirname, 'VITE_'))],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
}));
