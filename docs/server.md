# Publishing HANAKIRI

## GitHub Pages

1. Push to `main`.
2. Repository **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_PLAY_URL`: the full public address, `https://<user>.github.io/hanakiri/` or `https://<your domain>/hanakiri/`. It turns on the official copy guard, link previews and the canonical address. A malformed address stops the build;
   - `VITE_REPO_URL`: the repository address.
4. The workflow in `.github/workflows/deploy.yml` builds and publishes. After changing a variable, run it again from the Actions tab.

Custom domain: set it on the `<user>.github.io` repository only; the project sites then appear under it as `/<repo>/`.

## World leaderboard

Without configuration the game shows a local leaderboard of your best runs on that device. To turn on the global one:

1. Create a free project at [supabase.com](https://supabase.com), or reuse an existing one (all objects here start with `hk_`).
2. Open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](../supabase/schema.sql) and press **Run**. Running it again later is safe.
3. Copy the project URL, a **publishable** key (`sb_publishable_...`) and a **secret** key (`sb_secret_...`) from Settings → API Keys. The older `anon` and `service_role` keys work too while Supabase supports them.
4. Add repository secrets (Settings → Secrets and variables → Actions):
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: used by the game (the publishable key is public by design);
   - `SUPABASE_SERVICE_ROLE_KEY`: used only by the backup job. Never put it in the game or in `.env` files that get committed.

For local testing, copy `.env.example` to `.env.local` (git-ignored) and fill in the URL and publishable key.

Boards: **endless** (this week and all time) and **daily** (one board per day), each for the world or the player's own country. The country comes from the request's IP on the server (only the two-letter code is stored), or from the browser's time zone if the server can't tell. Nothing is asked from the player.

## Checking scores

The browser cannot write to the tables. The server keeps the time of every run and refuses a score that the rules
do not allow. A score that looks as if a program had played is kept but hidden until you look at it:

```sql
select id, mode, name, score, night, country, flags, created_at from hk_scores where flagged order by score desc;
update hk_scores set flagged = false where id = 123;   -- approve
delete from hk_scores where id = 123;                  -- remove a cheater
```

## Backups

[`.github/workflows/backup.yml`](../.github/workflows/backup.yml) downloads the whole `hk_scores` table every 3 days and keeps it as an artifact (`hk-scores-<date>`) for 30 days; older copies are deleted automatically. Every copy is complete, so the newest one always has every record. The request also keeps the free project from going to sleep. A score that couldn't be sent (offline, server asleep) is kept on the player's device and sent on their next visit.

## Copies on other sites

The official address comes from `VITE_PLAY_URL` (see above); `src/config.ts` needs no editing unless the game is also embedded elsewhere, such as itch.io. On any other host the game shows a permanent "Unofficial copy, play the original" banner and never talks to the world leaderboard, so re-uploads can't use or pollute it. While the variable is empty the guard is off.
