import { expect, test } from "@playwright/test";
import { GAME_PATHS, LAST_MOVE_2048, card, expectNoSideScroll, fast, riggedTable, saved, seed, watchErrors } from "./helpers";

// One test per bug fixed in the December 2026 audit. The ids match AUDIT.md.

test.describe("instant play", () => {
  test.beforeEach(async ({ page }) => {
    await fast(page);
  });

  test("B1 mines: the keyboard keeps its place on the board after a flip", async ({ page }) => {
    await seed(page, { "mines-round": { mines: 3, stake: 10, mineAt: [0, 1, 2], revealed: [24], status: "playing", hit: null } });
    await page.goto("/mines/");
    const tile = (n: number) => page.locator(".tile").nth(n);
    await tile(12).focus();
    await page.keyboard.press("Enter");
    await expect(tile(12)).toHaveAttribute("data-state", "gem");
    await expect(tile(12)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tile(13)).toBeFocused();
    // Back across the used tile.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(tile(11)).toBeFocused();
    // A used tile can't be flipped twice.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.locator('.tile[data-state="gem"]')).toHaveCount(2);
    // The board is one stop for the Tab key.
    await expect(page.locator('.tile[tabindex="0"]')).toHaveCount(1);
  });

  test("B1 tic tac toe: a whole game can be played with arrows and Enter", async ({ page }) => {
    await seed(page, { "tic-tac-toe": { level: "duo" } });
    await page.goto("/tic-tac-toe/");
    await page.locator(".ttt-cell").nth(4).focus();
    // X takes the middle row, O plays above it.
    for (const key of ["Enter", "ArrowUp", "Enter", "ArrowDown", "ArrowLeft", "Enter", "ArrowUp", "Enter", "ArrowDown", "ArrowRight", "ArrowRight", "Enter"]) {
      await page.keyboard.press(key);
    }
    await expect(page.locator("#status")).toHaveText("X wins!");
  });

  test("B1 rock paper scissors: the button you used keeps focus", async ({ page }) => {
    await page.goto("/rock-paper-scissors/");
    const paper = page.locator('[data-move="paper"]');
    await paper.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#log li")).toHaveCount(1);
    await expect(paper).toBeFocused();
  });

  test("B2 2048: holding N doesn't count as pressing it again", async ({ page }) => {
    await seed(page, { "2048-game": { tiles: [{ value: 8, row: 0, col: 0 }], score: 40, won: false } });
    await page.goto("/2048/");
    await page.keyboard.down("n");
    await page.keyboard.down("n");
    await page.keyboard.down("n");
    await page.keyboard.up("n");
    await expect(page.locator("#score")).toHaveText("40");
    await page.keyboard.press("n");
    await expect(page.locator("#score")).toHaveText("0");
  });

  test("B2 blackjack: holding H takes one card", async ({ page }) => {
    await seed(page, { "blackjack-table": riggedTable("2", "10", "3", "7", "2", "3", "2") });
    await page.goto("/blackjack/");
    await page.keyboard.press("n");
    await page.keyboard.down("h");
    await page.keyboard.down("h");
    await page.keyboard.up("h");
    await expect(page.locator("#player-hand .card")).toHaveCount(3);
  });

  test("B2 sudoku: holding H gives one hint", async ({ page }) => {
    await page.goto("/sudoku/");
    await page.keyboard.down("h");
    await page.keyboard.down("h");
    await page.keyboard.up("h");
    expect((await saved<{ hints: number }>(page, "sudoku-game")).hints).toBe(1);
  });

  test("B2 number guess: holding Enter on New number doesn't give up the game", async ({ page }) => {
    await seed(page, { "number-guess-game": { level: "normal", answer: 70, guesses: [50] } });
    await page.goto("/number-guess/");
    await page.locator("#again").focus();
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(page.locator("#status")).toContainText("Press again to give up");
    await expect(page.locator("#tries-left")).toHaveText("6");
  });

  test("B3 sudoku: undo brings back the notes a number cleared", async ({ page }) => {
    await page.goto("/sudoku/");
    const { puzzle } = await saved<{ puzzle: number[] }>(page, "sudoku-game");
    // Two empty cells in the same row.
    const row = [...Array(9).keys()].find((r) => puzzle.slice(r * 9, r * 9 + 9).filter((v) => v === 0).length >= 2)!;
    const [a, b] = [...Array(9).keys()].map((c) => row * 9 + c).filter((i) => puzzle[i] === 0) as [number, number];
    const cell = (i: number) => page.locator(".sd-cell").nth(i);
    await cell(a).click();
    await page.keyboard.press("n");
    await page.keyboard.press("5");
    await page.keyboard.press("6");
    await page.keyboard.press("n");
    await cell(b).click();
    await page.keyboard.press("5");
    await expect(cell(a)).toHaveText("6");
    await page.keyboard.press("u");
    await expect(cell(b)).toHaveText("");
    await expect(cell(a)).toHaveText("56");
  });

  test("B4 two tabs: the older tab can't overwrite the newer one, and catches up", async ({ page, context }) => {
    await seed(page, { "number-guess-game": { level: "normal", answer: 70, guesses: [] } });
    await page.goto("/number-guess/");
    await expect(page.locator("#tries-left")).toHaveText("7");

    const other = await context.newPage();
    await other.goto("/number-guess/");
    await other.locator("#guess-input").fill("50");
    await other.locator("#guess-input").press("Enter");
    await expect(other.locator("#tries-left")).toHaveText("6");

    // The older tab tries to save its own game, and loads the newer one instead.
    await page.locator("#guess-input").fill("10");
    await page.locator("#guess-input").press("Enter");
    await expect(page.locator("#history li")).toHaveText(["50 ↑"]);
    expect((await saved<{ guesses: number[] }>(other, "number-guess-game")).guesses).toEqual([50]);

    // Coming back to a tab is enough on its own, before anything is played.
    await page.locator("#guess-input").fill("60");
    await page.locator("#guess-input").press("Enter");
    await expect(page.locator("#history li")).toHaveText(["50 ↑", "60 ↑"]);
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(other.locator("#history li")).toHaveText(["50 ↑", "60 ↑"]);
  });

  test("B7 home: going back shows fresh records, theme and sound", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator('[data-stat="mines"]')).toHaveText("Not played yet");
    // What happens when the browser restores this page from its back/forward cache.
    await page.evaluate(() => {
      localStorage.setItem("luckbox:mines", JSON.stringify({ points: 250, rounds: 3, bestMultiplier: 2.5 }));
      localStorage.setItem("luckbox:settings", JSON.stringify({ sound: false }));
      localStorage.setItem("luckbox:theme", "dark");
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    await expect(page.locator('[data-stat="mines"]')).toHaveText("250 points, best 2.50×");
    await expect(page.locator("#sound-toggle")).toHaveText("Sound off");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("B7 a game restored from the back/forward cache picks up what was saved since", async ({ page }) => {
    await seed(page, { "number-guess-game": { level: "normal", answer: 70, guesses: [] } });
    await page.goto("/number-guess/");
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      localStorage.setItem("luckbox:number-guess-game", JSON.stringify({ level: "normal", answer: 70, guesses: [50, 60] }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    await expect(page.locator("#tries-left")).toHaveText("5");
  });

  test("B8 blackjack: losing your last chips still says how", async ({ page }) => {
    await seed(page, { blackjack: { chips: 5, bet: 5 }, "blackjack-table": riggedTable("10", "K", "5", "10") });
    await page.goto("/blackjack/");
    await page.keyboard.press("n");
    await page.keyboard.press("s");
    await expect(page.locator("#status")).toHaveText("Dealer's 20 beats 15. You lose 5. You're out of chips. Refill to keep playing.");
    await expect(page.locator("#refill")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#chips")).toHaveText("100");
    await expect(page.locator("#deal")).toBeFocused();
  });

  for (const [streak, best, record] of [[5, 5, false], [5, 4, true]] as const) {
    test(`B10 higher or lower: a run of ${streak} ${record ? "beats" : "only equals"} a best of ${best}`, async ({ page }) => {
      await seed(page, {
        "higher-or-lower": { bestStreak: best, runs: 1, rightCalls: 9, wrongCalls: 1 },
        // One right call from the end of the run: 4 → 5 if this is a record, or already on 5.
        "higher-or-lower-run": { deck: record ? [card("2"), card("K")] : [card("2")], current: card("Q"), streak: record ? 4 : 5, over: false, history: [card("Q")] },
      });
      await page.goto("/higher-or-lower/");
      if (record) await page.keyboard.press("ArrowUp");
      await page.reload();
      await page.keyboard.press("ArrowUp");
      await expect(page.locator("#status")).toHaveText(`Two of spades. Wrong call. Your run ends at 5${record ? ", a new best" : ""}.`);
    });
  }

  test("B11 B12 A5 number guess: errors are described, cleared, and one try is singular", async ({ page }) => {
    await seed(page, { "number-guess": { wins: 1, bestNormal: 1 } });
    await page.goto("/number-guess/");
    await expect(page.locator(".stat dd").nth(3)).toHaveText("1 try");
    const input = page.locator("#guess-input");
    await input.fill("500");
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription("Pick a number from 1 to 100.");
    await page.locator("#again").click();
    await expect(input).not.toHaveAttribute("aria-invalid");
    await expect(page.locator("#input-error")).toBeEmpty();
  });

  test("B14 reset: the button keeps its warning for as long as it is armed", async ({ page }) => {
    await page.goto("/mines/");
    const reset = page.locator("#reset-stats");
    await reset.click();
    await reset.click();
    await expect(reset).toHaveText("Stats reset");
    await reset.click();
    // Longer than "Stats reset" stays up, shorter than the warning.
    await page.waitForTimeout(1800);
    await expect(reset).toHaveText("Click again to reset");
  });

  test("B15 tic tac toe: a reload doesn't change who starts, finishing a game does", async ({ page }) => {
    await seed(page, { "tic-tac-toe": { level: "easy", nextStarter: "X" } });
    await page.goto("/tic-tac-toe/");
    await expect(page.locator("#status")).toContainText("You go first");
    await page.reload();
    await expect(page.locator("#status")).toContainText("You go first");
    for (let i = 0; i < 5 && (await page.locator("#board").getAttribute("data-over")) !== "true"; i++) {
      await expect(page.locator("#turn")).toHaveText("Your turn (X)");
      await page.locator('.ttt-cell[data-mark=""]').first().click();
      await expect(page.locator("#turn")).not.toHaveText("Computer is thinking…");
    }
    await page.keyboard.press("n");
    await expect(page.locator('.ttt-cell[data-mark="O"]')).toHaveCount(1);
    await expect(page.locator('.ttt-cell[data-mark="X"]')).toHaveCount(0);
  });

  test("F1 rock paper scissors: a reload keeps the list of rounds", async ({ page }) => {
    await page.goto("/rock-paper-scissors/");
    await page.keyboard.press("r");
    await expect(page.locator("#log li")).toHaveCount(1);
    await page.keyboard.press("p");
    await expect(page.locator("#log li")).toHaveCount(2);
    const rounds = await page.locator("#log li").allTextContents();
    await page.reload();
    await expect(page.locator("#log li")).toHaveText(rounds);
  });

  test("A2 letter and number shortcuts can be turned off and stay off", async ({ page }) => {
    await seed(page, { "2048-game": { tiles: [{ value: 8, row: 0, col: 1 }], score: 40, won: false } });
    await page.goto("/2048/");
    await page.getByRole("button", { name: "Turn letter and number shortcuts off" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Turn letter and number shortcuts on" })).toBeVisible();
    await page.keyboard.press("a");
    await expect(page.locator(".g2-tile")).toHaveCount(1);
    await page.keyboard.press("n");
    await expect(page.locator("#new-game-label")).toHaveText("New game");
    // Arrow keys are not letters, so they still work.
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".g2-tile")).toHaveCount(2);
    await page.goto("/blackjack/");
    await page.keyboard.press("n");
    await expect(page.locator("#player-hand .card")).toHaveCount(0);
    // On a board, number keys belong to the focused cell and keep working.
    await page.goto("/sudoku/");
    await page.locator(".sd-cell.is-selected").focus();
    await page.keyboard.press("5");
    await expect(page.locator(".sd-cell.is-selected")).toHaveText("5");
    await page.getByRole("button", { name: "Turn letter and number shortcuts on" }).click();
    await page.keyboard.press("h");
    await expect(page.locator("#status")).toContainText("Hint:");
  });

  for (const [path, group, pick] of [["/blackjack/", "#bets", 2], ["/mines/", "#mine-options", 2], ["/sudoku/", "#levels", 1], ["/tic-tac-toe/", "#levels", 3]] as const) {
    test(`A3 ${path} choosing an option keeps focus on it`, async ({ page }) => {
      await page.goto(path);
      const option = page.locator(`${group} button`).nth(pick);
      await option.focus();
      await page.keyboard.press("Enter");
      await expect(option).toHaveAttribute("aria-pressed", "true");
      await expect(option).toBeFocused();
      await expect(page.locator(`${group} [aria-pressed="true"]`)).toHaveCount(1);
    });
  }

  test("A4 starting again moves focus into the game", async ({ page }) => {
    await seed(page, {
      "higher-or-lower-run": { deck: [card("2")], current: card("Q"), streak: 0, over: false, history: [card("Q")] },
      "rock-paper-scissors-match": { you: 2, cpu: 2, target: 3, rounds: 4 },
      "2048-game": LAST_MOVE_2048,
    });
    await page.goto("/higher-or-lower/");
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#again")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#higher")).toBeFocused();

    await page.goto("/rock-paper-scissors/");
    for (let i = 0; i < 40 && (await page.locator("#again").isHidden()); i++) {
      await page.keyboard.press("r");
      await expect(page.locator('[data-move="rock"]')).toBeEnabled().catch(() => undefined);
    }
    await expect(page.locator("#again")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-move="rock"]')).toBeFocused();

    await page.goto("/2048/");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#try-again")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#board")).toBeFocused();
  });

  test("A6 notes mode and the restart warning are announced", async ({ page }) => {
    await seed(page, { "2048-game": { tiles: [{ value: 8, row: 0, col: 0 }], score: 40, won: false } });
    await page.goto("/sudoku/");
    await page.keyboard.press("n");
    await expect(page.locator("#status")).toContainText("Notes on");
    await page.keyboard.press("n");
    await expect(page.locator("#status")).toContainText("Notes off");
    await page.goto("/2048/");
    await page.keyboard.press("n");
    await expect(page.locator("#status")).toContainText("again to restart");
  });

  // Saves that used to stop the page, or start a game nobody could finish.
  const damaged: [string, string, Record<string, unknown>, RegExp][] = [
    ["blackjack with an empty hand entry", "/blackjack/", { "blackjack-table": { phase: "player", hands: [null], active: 0, dealer: [], shoe: [] } }, /Pick a bet/],
    ["blackjack with no hand left to play", "/blackjack/", { "blackjack-table": { phase: "player", hands: [{ cards: [], bet: 5, done: true }], active: 0, dealer: [], shoe: [] } }, /Pick a bet/],
    ["mines without mines", "/mines/", { "mines-round": { mines: 0, stake: 10, mineAt: [], revealed: [1], status: "playing", hit: null } }, /3 mines are hidden/],
    ["2048 with an empty tile entry", "/2048/", { "2048-game": { tiles: [null], score: 0, won: false } }, /Slide the tiles/],
    ["2048 with half a tile", "/2048/", { "2048-game": { tiles: [{ value: 2.5, row: 0, col: 0 }], score: 0, won: false } }, /Slide the tiles/],
    ["number guess with an unknown level", "/number-guess/", { "number-guess": { level: "toString" }, "number-guess-game": { level: "toString", answer: 5, guesses: [] } }, /from 1 to 100/],
    ["tic tac toe with an unknown level", "/tic-tac-toe/", { "tic-tac-toe": { level: "toString" } }, /New game on medium/],
    ["sudoku with an unknown level", "/sudoku/", { sudoku: { level: "toString" } }, /New easy puzzle/],
    ["sudoku with an impossible solution", "/sudoku/", { "sudoku-game": { puzzle: Array(81).fill(0), solution: Array(81).fill(1), values: Array(81).fill(0), notes: [], level: "easy", elapsed: 5, hints: 0, done: false } }, /New easy puzzle/],
    ["rock paper scissors with an unknown round", "/rock-paper-scissors/", { "rock-paper-scissors-match": { you: 1, cpu: 0, target: 3, rounds: 1, log: [["rock", "well"]] } }, /First to 3/],
  ];
  for (const [name, path, data, status] of damaged) {
    test(`S1 damaged save: ${name} starts a fresh game`, async ({ page }) => {
      const errors = watchErrors(page);
      await seed(page, data);
      await page.goto(path);
      await expect(page.locator("#status")).toHaveText(status);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("with animations", () => {
  test("B5 tic tac toe: a new game drops the move the computer was thinking about", async ({ page }) => {
    const errors = watchErrors(page);
    // Hold the computer's 450 ms of thinking until the test lets it finish, however slow the machine is.
    await page.addInitScript(() => {
      const real = window.setTimeout.bind(window);
      const held: (() => void)[] = [];
      window.setTimeout = ((fn: () => void, ms?: number) => (ms === 450 ? held.push(fn) : real(fn, ms))) as typeof window.setTimeout;
      (window as unknown as { finishThinking: () => void }).finishThinking = () => held.splice(0).forEach((fn) => fn());
    });
    await seed(page, { "tic-tac-toe": { level: "hard", nextStarter: "O" } });
    await page.goto("/tic-tac-toe/");
    await expect(page.locator("#turn")).toHaveText("Computer is thinking…");
    await page.locator("#levels button", { hasText: "Two players" }).click();
    await page.keyboard.press("1");
    await expect(page.locator('.ttt-cell[data-mark="X"]')).toHaveCount(1);
    await page.evaluate(() => (window as unknown as { finishThinking: () => void }).finishThinking());
    await expect(page.locator('.ttt-cell[data-mark="O"]')).toHaveCount(0);
    await expect(page.locator("#turn")).toHaveText("O to play");
    expect(errors).toEqual([]);
  });

  test("B6 2048: starting again right after losing doesn't show Game over", async ({ page }) => {
    await seed(page, { "2048-game": LAST_MOVE_2048 });
    await page.goto("/2048/");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#status")).toContainText("No moves left");
    await page.keyboard.press("n");
    await expect(page.locator("#score")).toHaveText("0");
    // Longer than the overlay's delay.
    await page.waitForTimeout(600);
    await expect(page.locator("#overlay")).toBeHidden();
  });
});

test.describe("small screens", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const path of ["/", ...GAME_PATHS]) {
    test(`A1 ${path} fits a 320px screen`, async ({ page }) => {
      await page.goto(path);
      await expectNoSideScroll(page);
      for (const part of await page.locator("#sound-toggle, h1, .ticket__name, .rps-arena, .rps-score").all()) {
        const fits = await part.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth && el.scrollWidth <= el.clientWidth);
        expect(fits, await part.innerText()).toBe(true);
      }
      // The score stays on one line: about as tall as its text.
      if (path === "/rock-paper-scissors/") {
        const lines = await page.locator(".rps-score").evaluate((el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight));
        expect(Math.round(lines)).toBe(1);
      }
    });
  }
});
