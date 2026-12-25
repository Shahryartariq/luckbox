import { describe, expect, it } from "vitest";
import type { Card } from "../../shared/cards";
import { createDeck } from "../../shared/cards";
import { seededRng } from "../../shared/rng";
import { HigherOrLower, odds, rankValue } from "./logic";

const c = (rank: Card["rank"]): Card => ({ rank, suit: "clubs" });

describe("odds", () => {
  it("aces are high", () => {
    expect(rankValue("A")).toBe(14);
    expect(rankValue("2")).toBe(2);
    expect(rankValue("K")).toBeGreaterThan(rankValue("Q"));
  });

  it("matches a full deck by hand", () => {
    const deck = createDeck().filter((x) => !(x.rank === "7" && x.suit === "clubs"));
    const o = odds(c("7"), deck);
    expect(o.higher).toBeCloseTo(28 / 51);
    expect(o.lower).toBeCloseTo(20 / 51);
    expect(o.same).toBeCloseTo(3 / 51);
    expect(o.higher + o.lower + o.same).toBeCloseTo(1);
  });

  it("knows a sure thing", () => {
    expect(odds(c("2"), [c("5"), c("K")]).higher).toBe(1);
  });
});

describe("HigherOrLower", () => {
  it("always calling the better side builds streaks, and a wrong call ends the run", () => {
    let best = 0;
    for (let seed = 0; seed < 50; seed++) {
      const game = new HigherOrLower(seededRng(seed));
      while (!game.over) {
        const o = game.odds;
        const before = game.streak;
        const { result } = game.call(o.higher >= o.lower ? "higher" : "lower");
        if (result === "right") expect(game.streak).toBe(before + 1);
        if (result === "tie") expect(game.streak).toBe(before);
        if (game.streak > 200) break;
      }
      best = Math.max(best, game.streak);
    }
    expect(best).toBeGreaterThan(3);
  });

  it("shows real odds when the deck has run out", () => {
    const game = new HigherOrLower(seededRng(2));
    game.deck = [];
    game.current = c("7");
    expect(game.odds.higher).toBeCloseTo(28 / 51);
    expect(game.cardsLeft).toBe(51);
  });

  it("saves and restores a run", () => {
    const game = new HigherOrLower(seededRng(4));
    game.call("higher");
    const copy = new HigherOrLower(seededRng(5));
    expect(copy.restore(JSON.parse(JSON.stringify(game.save())))).toBe(true);
    expect(copy.current).toEqual(game.current);
    expect(copy.deck).toEqual(game.deck);
    expect(copy.streak).toBe(game.streak);
    expect(copy.restore({ deck: "x" })).toBe(false);
    expect(copy.restore({ ...game.save(), current: { rank: "1", suit: "clubs" } })).toBe(false);
  });

  it("keeps going past the end of the deck", () => {
    const game = new HigherOrLower(seededRng(1));
    game.deck = [c("9")];
    game.current = c("5");
    expect(game.call("higher").result).toBe("right");
    expect(game.deck.length).toBe(0);
    game.call("lower");
    expect(game.deck.length).toBe(50);
  });
});

describe("long runs", () => {
  it("keeps only the last cards, so a save stays small", () => {
    const g = new HigherOrLower(seededRng(3));
    for (let i = 0; i < 200; i++) {
      g.call(g.odds.higher >= g.odds.lower ? "higher" : "lower");
      g.over = false;
      expect(g.history.length).toBeLessThanOrEqual(8);
      expect(g.history.at(-1)).toEqual(g.current);
    }
    expect(g.save().history).toEqual(g.history);
  });

  it("rejects damaged saves and keeps the current run", () => {
    const g = new HigherOrLower(seededRng(4));
    const good = g.save();
    const card = { ...g.current };
    for (const change of [{ deck: [null] }, { current: null }, { streak: 1.5 }, { streak: -1 }, { over: "no" }]) {
      expect(g.restore({ ...good, ...change }), JSON.stringify(change)).toBe(false);
    }
    expect(g.current).toEqual(card);
  });
});
