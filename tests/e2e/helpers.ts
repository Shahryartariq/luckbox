import AxeBuilder from "@axe-core/playwright";
import { type Page, expect } from "@playwright/test";

export const GAME_PATHS = ["/blackjack/", "/mines/", "/higher-or-lower/", "/sudoku/", "/2048/", "/tic-tac-toe/", "/rock-paper-scissors/", "/number-guess/"];

/** Fails the test on any uncaught error or console error. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

/** Turns animations off so tests don't wait on them. */
export async function fast(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
}

export async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

export async function expectNoSideScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Saves data as if from an earlier visit. Runs once per tab, so a reload keeps what the page saved since. */
export async function seed(page: Page, data: Record<string, unknown>): Promise<void> {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(`luckbox:${key}`, JSON.stringify(value));
  }, data);
}

export async function saved<T>(page: Page, key: string): Promise<T> {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(`luckbox:${k}`) ?? "null") as T, key);
}

export const card = (rank: string, suit = "spades") => ({ rank, suit });

/** A saved blackjack table whose shoe deals these ranks in order: you, dealer, you, dealer, then hits. */
export function riggedTable(...ranks: string[]) {
  const filler = Array.from({ length: 60 }, () => card("2", "clubs"));
  return { phase: "betting", hands: [], active: 0, dealer: [], shoe: [...filler, ...ranks.map((r) => card(r)).reverse()] };
}

/** A full 2048 board except that moving left merges the last two tiles and ends the game. */
export const LAST_MOVE_2048 = {
  tiles: [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2, 8, 8, 16, 32, 32].map((value, i) => ({ value, row: Math.floor(i / 4), col: i % 4 })),
  score: 100,
  won: false,
};
