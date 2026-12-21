# HANAKIRI 花斬

*Cut the shadows. Keep the blossoms.*

A browser rhythm-slash game set in a cherry grove at night. Shadow spirits, the **Kagebana**, fly out of a thousand-year sakura toward you. Each one rides a note of the night's song. Swipe through it on the beat, and the cut plays that note on a koto. Miss it, and the melody breaks and the tree loses a petal.

Everything you see and hear is made in code: the 3D grove, the spirits, the fox guide Kohaku, the 花斬 seal, the music and the sounds. There are no downloaded models, textures, fonts or samples.

## The game

- **One night = one song.** Every night is a new procedural song of 64 beats in a Japanese pentatonic mode (yo, in, hirajoshi, ryukyu or kumoi), with its own chords, bass and taiko. Spirits sit on its notes, so playing well literally plays the melody.
- **Cut on the beat.** A ring closes on each spirit. Perfect ±55 ms, Great ±110 ms, Good ±170 ms (±255 ms on night 1, narrowing to ±170 by night 5). Off-beat cuts show ◂ (early) or ▸ (late), so timing can be learned.
- **Gentle start, rising stakes.** Night 1 is 72 BPM, sparse, and spirits take 2.2 s to fly in. Every night adds 6 BPM (up to 150), more notes and a faster approach (down to 0.95 s by night 12), and a new kind of spirit joins on nights 1–6.
- **Combo and multiplier.** ×2 at 10, ×3 at 25, ×4 at 50, ×5 at 100. The multiplier ring and combo counter sit at the bottom of the screen.
- **Hanafubuki (blossom storm).** Perfect and Great cuts fill a gauge. When it is full, the grove turns into a blizzard of petals and every point is doubled for 16 beats.
- **Five petals.** A spirit that gets through, or a sacred lantern you cut, costs a petal. Every 30 combo regrows one.
- **Charms.** After each night pick one of three charms (12 in total, 6 unlocked by reaching later nights). Only one adds score directly; the rest change how you play.
- **Omens** from night 7: full moon (golden koi everywhere), spring gale (wild paths), evening mist (late, fast spirits), night of pairs.
- **Daily.** Five fixed nights with every spirit, the same songs, spirits and charm offers for everyone on the same UTC day, with its own board and a streak.

| Spirit | From night | What to do |
|---|---|---|
| 👻 Wisp | 1 | Cut on the beat, any direction |
| 🏮 Sacred lantern | 2 | Never cut it |
| 🐟 Golden koi | 2 | Rare: big bonus and an instant blossom storm |
| ➶ Arrow mask | 3 | Cut along the arrow (+50%); a tap or a wrong-way cut breaks the combo |
| ♊ Twins | 4 | One stroke through both pays a bonus |
| 👹 Oni mask | 5 | Two cuts: it recoils and returns two beats later |
| 🌫️ Ghost wisp | 6 | Fades mid-flight, reappears just before its beat |

### Why it's hard to put down (and why that's fair)

- **Instant start.** One tap from the menu to a count-in. No accounts, no menus to wade through.
- **Short rounds.** A night is 30–50 seconds. A run is a few minutes.
- **Visible progress.** Combo, multiplier ring, storm gauge, "▲ Record pace" chip, petals.
- **Near misses that help.** "Only 1 240 short of your best!" or "You were 82% through night 9." These say how close you were, without shaming.
- **Celebrations.** A new record gets a gold stamp, confetti petals and a fanfare. Unlocks (charms, blades) are revealed one by one on the result screen.
- **Rare golden events.** The golden koi is rare, worth a lot and starts a storm.
- **Daily ritual.** The daily is the same for everyone, so it can be compared and talked about. The share card is a spoiler-free emoji grid (one flower per night, from 🌸 to 🥀) in the style of Wordle.
- **Streak and weekly reset.** The daily streak unlocks a cosmetic blade. The weekly board resets every Monday at 00:00 UTC, so a new player always has a board they can top.
- **One more try.** One tap, or R, starts a new run from the result screen.
- **No money, no pressure.** There is nothing to buy. There are no timers that punish you for not coming back, no energy and no loot boxes. Unlocks are cosmetic or sidegrades and come only from playing.

## Research

Before choosing the concept I looked at what makes popular Japanese-themed games compelling, and at what keeps short browser games replayable. Summary:

1. **Nature as an art direction.** Ghost of Tsushima's team used wind, grass, falling leaves and bold colour fields as its main language, and as navigation (the "guiding wind"). Ghost of Yōtei's art director describes the goal as a "living painting" where foliage reacts to the wind. **Taken:** petals, wind and moving canopies carry the mood; one strong pink palette per scene; stylised, not photoreal. ([PlayStation Blog](https://blog.playstation.com/2020/07/09/crafting-the-world-of-tsushima/), [Game Developer](https://www.gamedeveloper.com/game-platforms/ghost-of-tsushima-design-analysis), [GamesRadar on Yōtei](https://www.gamesradar.com/games/open-world/ghost-of-yoteis-art-director-wanted-the-rpg-to-look-like-a-living-painting-but-the-detail-required-stresses-even-me-out-when-the-wind-blows-the-trees-know-how-strong-the-wind-is))
2. **Real Japan plus anime grade.** Recent Japan-inspired indies (Tanuki Pon's Summer, Mineko's Night Market) mix real places (shrines, torii, stone lanterns, festival lights) with an anime colour grade and soft lighting. **Taken:** torii gates, tōrō stone lanterns, chōchin lantern strings, fireflies and a pond under a colour-graded night sky. ([Creative Bloq](https://www.creativebloq.com/3d/video-game-design/how-tanuki-pons-summer-infuses-its-art-style-with-the-aesthetic-of-rural-japanese-festivals-and-anime), [GamesRadar](https://www.gamesradar.com/inside-minekos-night-market-how-studio-ghibli-japans-cat-island-and-allergies-combined-to-create-my-most-anticipated-cozy-game))
3. **Cozy, but with a skill core.** Cozy games sell calm, safety and beauty. Short-session hits sell one clear verb with instant feedback (the swipe of Fruit Ninja is the classic). **Taken:** a calm, beautiful place, with one satisfying verb (a brush-stroke swipe) and a skill ceiling from timing. ([Epic Games Store interview](https://store.epicgames.com/news/best-cozy-games-why-cozy-feature-interview))
4. **Rhythm feel.** Fair rhythm games use symmetric timing windows, clear early/late feedback and an audio clock, not frame time. **Taken:** windows of ±55/110/170 ms, the WebAudio clock (minus output latency) as the game clock, and early/late tags. ([dev.to on judgement windows](https://dev.to/skywalker_2de7de5f97df567/building-fair-rhythm-game-judgement-windows-in-javascript-1og9), [bugnet](https://bugnet.io/blog/how-to-design-a-rhythm-game))
5. **Daily, shared, spoiler-free.** Wordle grew because there was one puzzle a day for everyone and a coloured-square result that could be shared without spoilers. **Taken:** the daily run and the emoji card. ([Smithsonian](https://www.smithsonianmag.com/smart-news/heres-why-the-word-game-wordle-went-viral-180979439/), [Game Developer: Josh Wardle](https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success))
6. **Streaks, with care.** Streaks lift short-term return a lot (Duolingo's streak work is the usual example), but punishing streak loss creates anxiety. **Taken:** a daily streak that unlocks a cosmetic and nothing else. Losing it costs nothing. ([Yu-kai Chou on streak design](https://yukaichou.com/gamification-study/master-the-art-of-streak-design-for-short-term-engagement-and-long-term-success/), [GameAnalytics on snacking](https://www.gameanalytics.com/blog/how-to-encourage-more-snacking-and-less-feasting))
7. **Juice helps, but too much hurts.** Studies of "game feel" find that feedback improves the experience only up to a point. Too much screen shake and flashing hurts readability. **Taken:** effects scale with the judgement; shake and flash are small; the cut spatter leaves the next spirit readable; reduced-motion users get no camera shake. ([arXiv 2011.09201](https://arxiv.org/abs/2011.09201))
8. **Japan's mobile market** is led by anime-styled games and seasonal events. Sakura season is a widely recognised, positive motif worldwide. **Taken:** the sakura theme and a kanji seal used as UI ornament, but no real brands, places or folklore characters copied. ([42matters](https://42matters.com/top-grossing-mobile-games-japan))

**Chosen:** a rhythm-slash game. The core loop is short (a 30–50 s song), learnable (timing), deep (combo, storm, charms, omens) and plays well with touch, mouse or keys. That fits a browser game you play in short sessions.

**About realism.** Graphics that cannot be told apart from real people and animals are not possible with code-drawn assets running in a browser at 60 fps on a laptop or phone. HANAKIRI goes for high-end *stylised* quality instead: custom lighting with subsurface-style blossoms, a fog of depth, bloom, depth of field, colour grading, and hand-tuned particles.

## Play

| | Touch / mouse | Keyboard |
|---|---|---|
| Cut | swipe through a spirit; with a mouse just move the cursor through it, no click needed (tap works, except for arrows) | Space, J, F, K, X or Z cut the next spirit |
| Cut in a direction | swipe along the arrow | arrow keys or WASD |
| Pick a charm | tap a card | 1, 2, 3 |
| Pause | ❚❚ | Esc or P |
| Start / one more try | buttons | Enter / R |

Phones work in portrait and landscape. Portrait gets a wider field of view and a narrower spirit field so spirits stay reachable with a thumb.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check, then a static site in dist/
```

Dev-only URL flags (stripped from production builds): `?night=8` starts at a later night, `?auto` plays by itself (for testing). `window.__hk` exposes the run for debugging in dev.

```
src/
  game/       constants (data.ts), seeded song and chart generator (chart.ts), run logic and scoring (session.ts), RNG
  scene/      three.js: the grove (world.ts), trees, sky/ground/pond/gates/lanterns (env.ts), spirits, petals,
              shared lighting chunks (shaders.ts) and the post-processing chain (post.ts)
  ui/         brush-stroke overlay, SVG art (fox, seal), DOM helpers, menu screens
  i18n/       14 locales; the compiler checks that every locale has every key
  net/        world leaderboard (Supabase REST, optional) and country detection
  audio.ts    WebAudio: instruments, two original pieces, the procedural night songs, ambience, sound effects
  main.ts     HUD, game flow, input, main loop, adaptive quality
```

### Adding a language

Copy `src/i18n/locales/en.ts` to `xx.ts`, translate it, and register it in `src/i18n/index.ts`. `npm run build` fails if any key is missing or extra. Arabic switches the page to `dir="rtl"`.

## Design decisions

These were made without a review, so they are written down here to be easy to change.

- **Name.** 花斬 *hana-kiri*, "blossom cut". It is short, says what you do, and I found no game with that name.
- **Genre.** Rhythm plus slash, not a slicing game with random throws. The music gives every cut a reason and a timing, so skill is learnable and a run feels like a performance.
- **Notes from a scale.** Pentatonic modes have no "wrong" notes, so a generated song always sounds musical, and every cut adds to it. A miss stops a note, which is the most natural way to "hear" a mistake.
- **Spirits, not people.** The Kagebana are ink-and-paper masks with a soft body. They read well at a glance, they suit a stylised look, and they keep the game friendly for all ages. No blood: a cut spirit splits into two halves and dissolves into petals.
- **Mouse without clicking.** Holding a button while aiming made mouse play much harder than touch, so a moving mouse slices spirits on its own. A mouse never breaks sacred lanterns, with or without a button held, so sweeping it around or keeping the button pressed is never punished. Lanterns still cost a petal on touch, where every cut is a deliberate swipe. Trade-off: lanterns are no threat for mouse players, which makes mouse a little easier on the leaderboard; we accept that, since mouse aiming is the harder input overall.
- **Easy first nights.** Night 1 is slow (72 BPM), sparse, with a long approach and a wider Good window; the game reaches its full speed and density around nights 8–12. Players learn the verb before the game asks for speed.
- **Fair fail rules.** Wrong-way arrows break the combo but cost no petal. The fox-whisker charm forgives a mistake, petals regrow, and nothing is lost between runs.
- **Charms are sidegrades.** Only plum ink adds score (+15%). The rest make the game easier or different. That keeps leaderboard runs comparable and keeps the server's maximum easy to compute.
- **Daily = fixed levels.** Daily nights are levels 2, 4, 6, 8, 10 at 92–124 BPM, so everyone sees every spirit and the run stays about 3.5 minutes.
- **Look.** Hand-written shading instead of three.js lights: a moon, a sky/ground ambient, eight lantern lights, height fog, and blossoms with soft "subsurface" light and lacy edges. The post chain is a half-float scene target (MSAA when available), dual-filter bloom, a half-resolution depth of field, ACES tone mapping, colour grade, chromatic aberration, vignette, film grain, flash and hurt tint. Shaders guard against NaN/Inf.
- **Performance.** The trees are merged into a few meshes and instanced (one draw call per kind), petals fall on the GPU, there is a pixel-ratio cap per quality level, and the game steps down automatically ("auto") when the median frame time goes above about 21 ms. Medium turns off depth of field and lowers MSAA; low also turns off bloom and lets fewer petals fall. Graphics can be set by hand in Settings.
- **Audio.** Everything is synthesized: koto (plucked), shakuhachi (breathy), pads, bass, taiko, rim and wood clacks, temple bell, gong, plus wind, crickets and a far bell as ambience. The menu theme "Moon over the Grove" (D yo, 72 BPM) and every night's song were written for this game. Sound and music toggle separately.
- **Accessibility.** Every judgement is shown as text and kanji, not only colour. Arrows are drawn as brush strokes, not only colour. `prefers-reduced-motion` turns off camera shake, softens flashes and stops most UI motion.
- **Shared Supabase project.** Every database object is prefixed `hk_`, so HANAKIRI can share a free Supabase project with other games.

## Deploy (GitHub Pages)

1. Push to `main`.
2. Repository **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_PLAY_URL`: the full public address, `https://<user>.github.io/hanakiri/` or `https://<your domain>/hanakiri/`. It turns on the official copy guard, link previews and the canonical address. A malformed address stops the build;
   - `VITE_REPO_URL`: the repository address.
4. The workflow in `.github/workflows/deploy.yml` builds and publishes. After changing a variable, run it again from the Actions tab.

Custom domain: set it on the `<user>.github.io` repository only; the project sites then appear under it as `/<repo>/`.

## World leaderboard (optional, free)

Without configuration the game shows a local leaderboard of your best runs on that device. To turn on the global one:

1. Create a free project at [supabase.com](https://supabase.com), or reuse an existing one (all objects here start with `hk_`).
2. Open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. Running it again later is safe.
3. Copy the project URL, a **publishable** key (`sb_publishable_...`) and a **secret** key (`sb_secret_...`) from Settings → API Keys. The older `anon` and `service_role` keys work too while Supabase supports them.
4. Add repository secrets (Settings → Secrets and variables → Actions):
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: used by the game (the publishable key is public by design);
   - `SUPABASE_SERVICE_ROLE_KEY`: used only by the backup job. Never put it in the game or in `.env` files that get committed.

For local testing, copy `.env.example` to `.env.local` (git-ignored) and fill in the URL and publishable key.

Boards: **endless** (this week and all time) and **daily** (one board per day), each for the world or the player's own country. The country comes from the request's IP on the server (only the two-letter code is stored), or from the browser's time zone if the server can't tell. Nothing is asked from the player.

### Anti-cheat

The browser can't write to the table. It can only call three database functions:

- `hk_start_run(client, mode)`: the server starts its own clock for the run (a daily can only start on its own UTC day);
- `hk_checkpoint_run(run, night, score)`: after each cleared night, checks that the night lasted as long as its song and that the points are physically possible;
- `hk_submit_score(...)`: final checks, then the score is stored.

The limits are hard physical limits from the rules, so no real player can pass them:

- a night lasts (4 + 64) beats: 68 × 60 / BPM seconds, with BPM = min(150, 72 + 6 (n − 1)) in endless and 92 + 8 (i − 1) in the daily. Nothing in the game shortens a night;
- notes sit on an eighth-note grid and twins come in pairs, so a night has at most 256 cuts, and there are never more than 10 cuts a second;
- one cut is worth at most 2 300 points (100 perfect × 1.5 arrow + 50 twin bonus, × 5 combo × 2 storm × 1.15 plum ink), and a golden koi at most 5 750, three a night at most;
- a daily has at most 5 nights.

Bot signals (metronome-exact timing, with a spread of signed timing offsets under 6 ms over 40+ cuts; scripted input events; automated browsers) never delete a score. They hide it until you review it. Scores can't be edited or deleted through the API, and runs can't be submitted twice. A run that started while the server was unreachable is still kept, for review.

Review in the SQL editor:

```sql
select id, mode, name, score, night, country, flags, created_at from hk_scores where flagged order by score desc;
update hk_scores set flagged = false where id = 123;   -- approve
delete from hk_scores where id = 123;                  -- remove a cheater
```

No browser game can stop a determined cheater completely. This makes cheating slow, hard and visible.

### Backups and keep-alive

[`.github/workflows/backup.yml`](.github/workflows/backup.yml) downloads the whole `hk_scores` table every 3 days and keeps it as an artifact (`hk-scores-<date>`) for 30 days; older copies are deleted automatically. Every copy is complete, so the newest one always has every record. The request also keeps the free project from going to sleep. A score that couldn't be sent (offline, server asleep) is kept on the player's device and sent on their next visit.

## Official copy guard

The official address comes from `VITE_PLAY_URL` (see Deploy); `src/config.ts` needs no editing unless the game is also embedded elsewhere, such as itch.io. On any other host the game shows a permanent "Unofficial copy, play the original" banner and never talks to the world leaderboard, so re-uploads can't use or pollute it. While the variable is empty the guard is off.

## License

**Source available, all rights reserved.** The code is public so you can read it and learn from it, but you may not re-host, redistribute, publish modified versions of, or commercially use the game without permission. Screenshots, videos and streams are welcome. See [LICENSE](LICENSE).

All names, places, spirits and characters in the game are fictional. HANAKIRI is an original game and is not affiliated with any of the games mentioned in the research notes.
