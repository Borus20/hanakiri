# HANAKIRI 花斬

A rhythm game in a cherry grove at night. Shadow spirits fly out of an old sakura tree, each on a note of the night's
song. Cut one on the beat and the cut plays that note on a koto. Miss it, and the note is gone from the melody and
the tree loses a petal.

![A path under cherry trees leads to a red gate at night](docs/grove.webp)

It runs in the browser, on computers and phones. The grove, the spirits, the songs and the sounds are made by code.

## How it plays

Every night is a new song of 64 beats in a Japanese pentatonic scale. The first is slow, 72 beats a minute; each next
one is faster, up to 150. A ring closes around every spirit and shows when to cut.

| Spirit         | From night | What to do                                         |
| -------------- | ---------- | -------------------------------------------------- |
| Wisp           | 1          | Cut on the beat, in any direction                  |
| Sacred lantern | 2          | Leave it alone                                     |
| Golden koi     | 2          | Rare; brings a blossom storm at once               |
| Arrow mask     | 3          | Cut along the arrow                                |
| Twins          | 4          | One stroke through both                            |
| Oni mask       | 5          | Two cuts; it comes back two beats later            |
| Ghost wisp     | 6          | Fades on the way and shows up just before the beat |

Good cuts fill a gauge. When it is full, the grove turns into a storm of petals and points count double for 16 beats.
After each night you choose one of three charms. The daily run has the same five nights for everyone.

## Controls

|                  | Touch or mouse                         | Keyboard               |
| ---------------- | -------------------------------------- | ---------------------- |
| Cut              | swipe; with a mouse no click is needed | Space, J, F, K, X or Z |
| Cut an arrow     | swipe along it                         | arrow keys or W A S D  |
| Choose a charm   | tap a card                             | 1, 2, 3                |
| Pause            | ❚❚                                     | Esc or P               |
| Start, once more | buttons                                | Enter, R               |

## Run

```
npm install
npm run dev
npm run build
```

While developing, `?night=8` starts at a later night and `?auto` lets the game play itself.

| Folder         | What is inside                                                          |
| -------------- | ----------------------------------------------------------------------- |
| `src/game`     | numbers and rules, the generator of songs, scoring                      |
| `src/scene`    | grove, trees, sky, pond, spirits, petals, lighting and picture effects  |
| `src/ui`       | the brush stroke, drawings, menus                                       |
| `src/i18n`     | texts; the build stops if one is missing                                |
| `src/net`      | world leaderboard                                                       |
| `src/audio.ts` | koto, shakuhachi, taiko and the other instruments, songs, sound effects |

English, Spanish, Portuguese, French, German, Italian, Russian, Turkish, Chinese, Japanese, Korean, Hindi,
Indonesian and Arabic.

The world leaderboard is optional. [docs/server.md](docs/server.md) tells how to publish the game and switch it on.

## Licence

All rights reserved. You may read the code and learn from it. Hosting the game elsewhere, publishing changed versions
and commercial use need permission. Screenshots, videos and streams are welcome. See [LICENSE](LICENSE).
