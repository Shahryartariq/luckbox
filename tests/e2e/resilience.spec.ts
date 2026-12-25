import { type Page, expect, test } from "@playwright/test";
import { GAME_PATHS, LAST_MOVE_2048, card, expectAccessible, expectNoSideScroll, fast, riggedTable, saved, seed, watchErrors } from "./helpers";

/** One move in each game, checked by what it changes on screen. */
const PLAY: Record<string, (page: Page) => Promise<void>> = {
  "/blackjack/": async (page) => {
    await page.locator("#deal").click();
    await expect(page.locator("#player-hand .card")).not.toHaveCount(0);
  },
  "/mines/": async (page) => {
    await page.locator(".tile").first().click();
    await expect(page.locator(".tile").first()).not.toHaveAttribute("data-state", "hidden");
  },
  "/higher-or-lower/": async (page) => {
    await page.locator("#higher").click();
    await expect(page.locator("#trail .card")).toHaveCount(1);
  },
  "/sudoku/": async (page) => {
    await page.locator("#hint").click();
    await expect(page.locator("#status")).toContainText("Hint:");
  },
  "/2048/": async (page) => {
    const before = await page.locator("#board-text").textContent();
    for (const key of ["ArrowLeft", "ArrowUp"]) await page.keyboard.press(key);
    await expect(page.locator("#board-text")).not.toHaveText(before ?? "");
  },
  "/tic-tac-toe/": async (page) => {
    await expect(page.locator("#turn")).toHaveText("Your turn (X)");
    await page.locator('.ttt-cell[data-mark=""]').first().click();
    await expect(page.locator('.ttt-cell[data-mark="X"]')).toHaveCount(1);
  },
  "/rock-paper-scissors/": async (page) => {
    await page.locator('[data-move="rock"]').click();
    await expect(page.locator("#log li")).toHaveCount(1);
  },
  "/number-guess/": async (page) => {
    await page.locator("#guess-input").fill("50");
    await page.locator("#guess-btn").click();
    await expect(page.locator("#history li")).toHaveCount(1);
  },
};

test.describe("storage problems", () => {
  test.beforeEach(async ({ page }) => fast(page));

  test("every game can be played when the browser blocks storage", async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Access is denied for this document.", "SecurityError");
        },
      });
    });
    for (const path of GAME_PATHS) {
      await page.goto(path);
      await PLAY[path]!(page);
    }
    await page.goto("/");
    await expect(page.locator('[data-stat="mines"]')).toHaveText("Not played yet");
    expect(errors).toEqual([]);
  });

  test("every game can be played when storage is full", async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    });
    for (const path of GAME_PATHS) {
      await page.goto(path);
      await PLAY[path]!(page);
    }
    expect(errors).toEqual([]);
  });

  const KEYS = ["blackjack", "blackjack-table", "mines", "mines-round", "higher-or-lower", "higher-or-lower-run", "sudoku", "sudoku-game", "2048", "2048-game", "tic-tac-toe", "tic-tac-toe-game", "rock-paper-scissors", "rock-paper-scissors-match", "number-guess", "number-guess-game", "settings"];
  const JUNK: [string, string][] = [
    ["cut-off JSON", '{"chips":'],
    ["null", "null"],
    ["a list", "[null]"],
    ["the wrong types", JSON.stringify({ chips: "x", bet: null, points: {}, level: 7, tiles: {}, deck: 3, hands: "no", board: [1], log: {}, guesses: "50", puzzle: null })],
    ["a very large value", JSON.stringify({ level: "x".repeat(1_000_00), tiles: Array(5000).fill({ value: 2, row: 0, col: 0 }), guesses: Array(5000).fill(1) })],
  ];
  for (const [name, junk] of JUNK) {
    test(`every page starts fresh when everything saved is ${name}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.addInitScript(
        ([keys, value]) => {
          for (const key of keys) localStorage.setItem(`luckbox:${key}`, value);
        },
        [KEYS, junk] as const,
      );
      for (const path of GAME_PATHS) {
        await page.goto(path);
        await PLAY[path]!(page);
      }
      await page.goto("/");
      await expect(page.locator("[data-stat]").first()).toHaveText("Not played yet");
      expect(errors).toEqual([]);
    });
  }
});

test.describe("bad connections", () => {
  test("every game keeps working after the connection drops", async ({ page, context }) => {
    await fast(page);
    for (const path of GAME_PATHS) {
      const errors = watchErrors(page);
      await page.goto(path);
      await context.setOffline(true);
      await PLAY[path]!(page);
      expect(errors).toEqual([]);
      await context.setOffline(false);
    }
  });

  test("the page can be read while the script is still loading, then becomes playable without moving", async ({ page }) => {
    await fast(page);
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/assets/*.js", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/mines/", { waitUntil: "commit" });
    await expect(page.getByRole("heading", { name: "Mines", level: 1 })).toBeVisible();
    await expect(page.locator("#howto-title")).toBeVisible();
    await expect(page.locator("#cash-out")).toBeDisabled();
    const top = (): Promise<number> => page.locator("#howto-title").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const before = await top();
    release();
    await PLAY["/mines/"]!(page);
    // The status line fills in, which may add one line of text.
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(30);
  });
});

test.describe("pressing twice", () => {
  test("a double click deals one hand and takes one bet", async ({ page }) => {
    await seed(page, { "blackjack-table": riggedTable("10", "9", "5", "7") });
    await page.goto("/blackjack/");
    await page.locator("#deal").dblclick();
    await expect(page.locator("#player-hand .card")).toHaveCount(2);
    await expect(page.locator("#chips")).toHaveText("100");
  });

  test("mashing the keys plays one round of rock paper scissors at a time", async ({ page }) => {
    await page.goto("/rock-paper-scissors/");
    await page.keyboard.press("r");
    await page.keyboard.press("p");
    await page.keyboard.press("s");
    await expect(page.locator("#log li")).toHaveCount(1);
    await expect(page.locator('[data-move="rock"]')).toBeEnabled();
    expect((await saved<{ rounds: number }>(page, "rock-paper-scissors")).rounds).toBe(1);
  });

  test("clicking while the computer thinks doesn't give you an extra move", async ({ page }) => {
    await seed(page, { "tic-tac-toe": { level: "easy", nextStarter: "X" } });
    await page.goto("/tic-tac-toe/");
    await page.locator(".ttt-cell").nth(0).click();
    await page.keyboard.press("2");
    await page.keyboard.press("3");
    await expect(page.locator("#turn")).toHaveText("Your turn (X)");
    await expect(page.locator('.ttt-cell[data-mark="X"]')).toHaveCount(1);
    await expect(page.locator('.ttt-cell[data-mark="O"]')).toHaveCount(1);
  });

  test("paying out a cleared Mines board happens once", async ({ page }) => {
    await fast(page);
    // Every safe tile but one is flipped.
    const safe = [...Array(24).keys()].filter((i) => i >= 3);
    await seed(page, { mines: { points: 90, rounds: 1 }, "mines-round": { mines: 3, stake: 10, mineAt: [0, 1, 2], revealed: safe, status: "playing", hit: null } });
    await page.goto("/mines/");
    await page.locator(".tile").nth(24).dblclick();
    await page.keyboard.press("c");
    await expect(page.locator("#status")).toContainText("Board cleared!");
    expect(await saved(page, "mines")).toMatchObject({ points: 90 + 23000, cashOuts: 1, rounds: 1 });
  });
});

test.describe("games under way and finished", () => {
  const run = { deck: [card("2"), card("9", "hearts")], current: card("Q"), streak: 3, over: false, history: [card("4"), card("Q")] };
  const states: [string, string, Record<string, unknown>, string[]][] = [
    ["a split hand", "/blackjack/", { "blackjack-table": riggedTable("8", "10", "8", "7", "3", "K") }, ["n", "p"]],
    ["a finished hand", "/blackjack/", { "blackjack-table": riggedTable("10", "9", "10", "7") }, ["n", "s"]],
    ["a mine hit", "/mines/", { "mines-round": { mines: 10, stake: 10, mineAt: [...Array(10).keys()], revealed: [24], status: "playing", hit: null } }, ["click .tile"]],
    ["a run in progress", "/higher-or-lower/", { "higher-or-lower-run": run }, []],
    ["a finished run", "/higher-or-lower/", { "higher-or-lower-run": run }, ["ArrowUp"]],
    ["notes and a clash", "/sudoku/", {}, ["n", "1", "5", "9", "n", "ArrowRight", "1", "ArrowRight", "1"]],
    ["the end of the game", "/2048/", { "2048-game": LAST_MOVE_2048 }, ["ArrowLeft"]],
    ["a won game", "/tic-tac-toe/", { "tic-tac-toe": { level: "duo" } }, ["1", "4", "2", "5", "3"]],
    ["rounds played", "/rock-paper-scissors/", { "rock-paper-scissors-match": { target: 3, log: [["rock", "rock"], ["rock", "paper"], ["rock", "scissors"]] } }, []],
    ["guesses and an error", "/number-guess/", { "number-guess-game": { level: "normal", answer: 70, guesses: [50, 90] } }, ["5", "0", "Enter"]],
  ];
  for (const scheme of ["light", "dark"] as const) {
    for (const [name, path, data, keys] of states) {
      test(`${path} with ${name} passes accessibility checks (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await seed(page, data);
        await page.goto(path);
        for (const key of keys) {
          // The two-player board and dealer turns settle on the next frame.
          if (key.startsWith("click ")) await page.locator(key.slice(6)).first().click();
          else await page.keyboard.press(key);
          await page.evaluate(() => new Promise((done) => setTimeout(done)));
        }
        await expectAccessible(page);
        await expectNoSideScroll(page);
      });
    }
  }
});
