# Luckbox

Eight browser games, from Blackjack and Mines to Sudoku and 2048. No sign-up; records stay in the browser. Live: https://luckbox-kappa.vercel.app

## Stack

TypeScript with no framework, Vite (multi-page), Vitest, Playwright, Lighthouse CI.

Package manager: npm. Node.js: >=20.19 (see `package.json`).

## Commands

- `npm run dev`: start the dev server
- `npm run build`: production build
- `npm run lint`: lint
- `npm run typecheck`: type-check
- `npm test`: unit tests
- `npm run test:e2e`: browser tests (Playwright)
- `npm run check`: run all checks

Other scripts are in `package.json`.

## Rules

- Never commit to `main`. Work on a branch and open a pull request.
- Before opening a pull request, run `npm run check`. CI runs on every pull request.
- Write commit messages and pull request titles as one plain sentence that says what changed.
- Never commit secrets or `.env` files.
- No framework: do not add React or any other UI library.
- Each game has its own folder at the repo root with its page, and its code under `src/games`. Shared code goes in `src/shared`.
- Nothing is sent to a server. Records and settings stay in the browser.
- When behaviour or setup changes, update `README.md` in the same pull request.
