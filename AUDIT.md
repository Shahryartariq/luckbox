# Audit, 24 December 2026

Line numbers refer to `56cd502`, the commit this audit started from. "Seen" means reproduced in the running build. "Read" means found in the code only.

## What luckbox is

Eight browser games for anyone who wants a quick round with no sign-up. It is a static site: one HTML page per game, TypeScript with no framework, built by Vite, hosted on Vercel. There is no server, account, database or API, so those parts of a normal audit do not apply. Records, settings and the round in progress live in `localStorage`.

## User flows

| Flow | State before this pass |
| --- | --- |
| Pick a game on the home page, see your records there | Works, stale after Back (B7) |
| Blackjack: bet, deal, hit, stand, double, split, refill | Works, B8, B9 |
| Mines: choose mines, flip, cash out, refill | Works by mouse, broken by keyboard (B1) |
| Higher or Lower: call, streak, new run | Works, B10 |
| Sudoku: place, note, erase, undo, hint, solve, new puzzle | Undo loses notes (B3) |
| 2048: slide, win, keep going, game over, new game | Works, B2, B6 |
| Tic Tac Toe: computer or two players, give up, new game | Broken by keyboard (B1), errors (B5) |
| Rock Paper Scissors: match to three | Works, keyboard focus lost (B1), log lost on reload (F1) |
| Number Guess: guess, give up, change level | Works, B11, B12 |
| Reload mid-game and carry on (every game) | Works, crashes on damaged saves (S1) |
| Theme, sound, reset stats, 404 | Works, B7, B14 |

No stubs, TODOs, dead buttons or mock data were found.

## Baseline

| Check | Result |
| --- | --- |
| `npm ci`, lint, typecheck, build | Pass |
| `npm audit` | 1 low advisory (S2) |
| Unit tests | 67 of 67 pass |
| Browser tests | 110 of 110 pass, but only after fixing D1 |
| `npm run lighthouse` | Fails: `lhci` is not installed (D2) |

## After the fixes

Clean install (`node_modules` deleted, then `npm ci`), same PC as the baseline.

| Check | Before | After |
| --- | --- | --- |
| `npm audit` | 1 low | 0 |
| Lint, typecheck, build | Pass | Pass |
| Unit tests | 67 of 67 | 128 of 128 |
| Browser tests (desktop and phone) | 110 of 110 | 270 of 270 |
| `npm run lighthouse` | Would not start | Runs; CI runs it on every pull request |
| Unbeatable Tic Tac Toe, search from an empty board | 357 to 455 ms | 43 to 55 ms |
| Hard Sudoku, median time to make one | 9.8 ms | about 4 ms |
| Hard Sudoku, most clues seen | 32 | 28 |

Every B, F and S1 row has a test in `tests/e2e/regressions.spec.ts` or next to the game's logic that fails on `56cd502` and passes now. The slowest hard Sudokus did not get faster; only the typical one did.

Not checked here: a real back/forward cache restore (Playwright doesn't use that cache, so B7 is tested with a simulated event), and a real screen reader or iPhone.

## Findings

All 37 are fixed. Nothing was deferred.

### Broken flows and bugs

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| B1 | High | `src/games/mines/main.ts:115`, `src/games/tic-tac-toe/main.ts:101`, `src/games/rock-paper-scissors/main.ts:37` | Seen. Playing a tile, cell or hand disables the focused button, so focus drops to the page. Arrow keys stop working after one move in Mines and Tic Tac Toe, and cannot cross a used tile. | Use `aria-disabled` so used cells keep focus; one tab stop per board | Fixed |
| B2 | High | `src/shared/dom.ts:28`, `src/games/2048/main.ts:215` | Seen. Holding N counts as the second "press again" and wipes the game. Holding H in Sudoku or Blackjack fires many hints or hits. Holding Enter on a button does the same. | Ignore key repeats for everything except movement | Fixed |
| B3 | High | `src/games/sudoku/main.ts:209` | Seen. Placing a number clears it from the notes around it, but Undo does not bring those notes back. | Record every cell a move touches | Fixed |
| B4 | Medium | `src/shared/storage.ts:41` | Seen. With a game open in two tabs, the older tab overwrites the newer one's chips and stats. | An older tab stops saving and reloads when you return to it | Fixed |
| B5 | Medium | `src/games/tic-tac-toe/main.ts:147` | Seen. Starting a new game while the computer is thinking throws an error, or plays the old game's move in the new one. | Drop the pending move if the game changed | Fixed |
| B6 | Medium | `src/games/2048/main.ts:171` | Seen. Pressing N right after losing shows "Game over" on top of the new game. | Cancel the pending overlay | Fixed |
| B7 | Medium | `src/home/main.ts:51`, `src/shared/theme.ts:56`, `src/shared/sound.ts:9` | Seen with a simulated event. When the browser restores a page from its back/forward cache, records, theme and sound are out of date. | Refresh on `pageshow` and `storage` | Fixed |
| B8 | Medium | `src/games/blackjack/main.ts:174` | Seen. Losing your last chips hides how the hand ended. | Say the result, then that you are out of chips | Fixed |
| B9 | Low | `src/games/blackjack/logic.ts:140` | Read. The shoe can be reshuffled in the middle of a hand, putting cards already on the table back in. | Reshuffle only between rounds | Fixed |
| B10 | Low | `src/games/higher-or-lower/main.ts:80` | Seen. Equalling your best streak is called "a new best". | Track whether this run beat the record | Fixed |
| B11 | Low | `src/games/number-guess/main.ts:88` | Seen. After a bad guess, a new number still shows the input as invalid. | Clear the state on start | Fixed |
| B12 | Low | `src/games/number-guess/main.ts:28` | Read. Stats say "1 tries". | Use the singular | Fixed |
| B13 | Low | `src/games/mines/logic.ts:9` | Seen. Rounding error underpays a cleared 10-mine board: 32,687,599 instead of 32,687,600. | Work in whole hundredths | Fixed |
| B14 | Low | `src/shared/shell.ts:60` | Read. Resetting twice quickly relabels the button while it is still armed. | One timer | Fixed |
| B15 | Low | `src/games/tic-tac-toe/main.ts:176` | Seen. Reloading an empty board swaps who starts, and lets you skip games where the computer opens. | Swap only when a game ends | Fixed |
| F1 | Low | `src/games/rock-paper-scissors/main.ts:141` | Seen. The score survives a reload but the list of rounds does not. | Save the rounds too | Fixed |
| F2 | Low | `src/games/sudoku/logic.ts:105` | Seen. More than half of "hard" puzzles have 28 or more clues, up to 32, which is a medium. | Retry until within 2 clues of the target, and keep the closest | Fixed |

### Security and data integrity

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| S1 | Medium | `src/games/blackjack/logic.ts:279`, `src/games/mines/logic.ts:92`, `src/games/2048/logic.ts:146`, `src/games/tic-tac-toe/logic.ts:168`, `src/games/number-guess/logic.ts:76`, `src/games/sudoku/main.ts:26` | Seen. Some damaged saves crash the page on every visit, so the game stays dead until site data is cleared. Others give an unwinnable or impossible game. | Check every field; ignore inherited names such as `toString` | Fixed |
| S2 | Low | `package.json:37` | Seen. `minimatch` 11.0.8 has a low advisory (GHSA-3924-r96c-gp9w). Development only, never shipped. | Raise the override | Fixed |

Checked and fine: security headers and CSP on the live site, no secrets in the repo, no `innerHTML`, no third-party requests.

### Interface and accessibility

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| A1 | High | `src/styles/base.css:163`, `src/home/home.css:13` | Seen. Every page scrolls sideways at 320px, and the home title and Sound button are cut off (WCAG 1.4.10). | Let the top bar shrink and wrap; smaller minimum title | Fixed |
| A2 | Medium | `src/shared/dom.ts:26` | Read. Single-letter shortcuts cannot be turned off, which trips up speech input (WCAG 2.1.4, level A). | Add an on/off switch by the keyboard help | Fixed |
| A3 | Medium | `src/games/*/main.ts`, for example `blackjack/main.ts:106` | Seen. Choosing a bet, mine count or level rebuilds the buttons, so keyboard focus is lost. | Update the buttons in place | Fixed |
| A4 | Medium | `src/games/2048/main.ts:244`, `higher-or-lower/main.ts:94`, `rock-paper-scissors/main.ts:126` | Read. "Try again", "New run" and "New match" hide themselves and drop focus. | Move focus to the board or first move | Fixed |
| A5 | Low | `number-guess/index.html` | Read. The error text is not linked to the input. | `aria-describedby` | Fixed |
| A6 | Low | `src/games/sudoku/main.ts:375`, `src/games/2048/main.ts:183` | Read. Turning notes on with N, and the "press again to restart" step, are silent for screen readers. | Announce them | Fixed |
| A7 | Low | `src/styles/base.css`, `src/games/tic-tac-toe/style.css` | Seen. On phones "Sound on" wraps to two lines and the opponent picker breaks unevenly. | Keep one line; options stretch to fill each row | Fixed |
| A8 | Low | `src/games/*/style.css` | Read. Fast taps on board cells can trigger double-tap zoom. | `touch-action: manipulation` | Fixed |
| A9 | Low | `tic-tac-toe/index.html` | Read. Help says medium blocks "most of the time"; it always blocks. | Correct the text | Fixed |

### Performance and algorithms

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| P1 | Medium | `src/games/tic-tac-toe/logic.ts:40` | Seen. Opening on unbeatable searches the whole game tree again: a 709 ms freeze at 4x CPU slowdown. | Remember positions already scored | Fixed |
| P2 | Low | `src/games/sudoku/logic.ts:31` | Seen. The solver rescans 20 neighbours for every candidate. Up to 20 ms for a hard puzzle on a PC. | Track used numbers as bitmasks | Fixed |
| P3 | Low | `src/games/higher-or-lower/logic.ts:107` | Read. The card history grows for the whole run, though only 8 are shown. | Keep 8 | Fixed |

Bundles (under 4 KB gzipped per game), fonts, images and caching are already in good shape.

### SEO

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| E1 | Low | `vite.config.ts:93` | Read. Every sitemap `lastmod` is the build date, so it claims all pages change on every deploy. Search engines ignore dates they can't trust. | Remove it | Fixed |
| E2 | Low | `public/manifest.webmanifest` | Read. No `id`, so the installed app's identity depends on `start_url`. | Add it | Fixed |

Titles, descriptions, canonicals, Open Graph, structured data, robots, headings and internal links were checked and are fine.

### Tooling and dead code

| Id | Severity | Where | What is wrong | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| D1 | Medium | `playwright.config.ts:28` | Seen. If another project is using port 4173, the browser tests run against that project. | Never reuse a server; allow `PORT` | Fixed |
| D2 | Medium | `package.json:25` | Seen. `npm run lighthouse` is documented but fails. | Run the same pinned version as CI | Fixed |
| D3 | Low | `scripts/serve.mjs:47` | Seen. A malformed URL such as `/%zz` crashes the local server. | Answer 400 | Fixed |
| D4 | Low | `src/shared/dom.ts:51`, `src/shared/cards.ts:33`, `src/shared/games.ts:10` | Read. `confirmTwice`, `rankOrder` and `keys` are unused. | Remove | Fixed |

## Missing features

**Necessary:** none. Every game can be played from start to finish.

**Recommended, small (built in this pass):** the shortcut switch (A2) and the saved round list (F1).

**Recommended, larger:** see [Proposals](#proposals).

## Proposals

Not built. Effort is for one developer.

| Idea | Why | Effort |
| --- | --- | --- |
| More games | Already asked for; needs a decision on which ones | 1 to 2 days each |
| Offline play (service worker) | The site is already installable, but opens to an error with no connection | 1 day |
| Back up and restore records | Clearing the browser loses every record | Half a day |
| Daily Sudoku | Same puzzle for everyone each day; a reason to return | 1 day |
| 2048 undo, Sudoku automatic notes | Common in other versions of these games | Half a day each |
| Rules and strategy text per game | More for search engines to index than the current short help | 1 day |
