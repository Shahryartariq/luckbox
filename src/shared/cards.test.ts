import { describe, expect, it } from "vitest";
import { cardLabel, createDeck, isRed, shuffledDeck } from "./cards";
import { cryptoRng, randomInt, seededRng, shuffle } from "./rng";

describe("decks", () => {
  const key = (c: { rank: string; suit: string }): string => c.rank + c.suit;

  it("has 52 different cards, half of them red", () => {
    const deck = createDeck();
    expect(new Set(deck.map(key)).size).toBe(52);
    expect(deck.filter(isRed)).toHaveLength(26);
  });

  it("shuffling several decks keeps every card", () => {
    const shoe = shuffledDeck(4, seededRng(1));
    expect(shoe.map(key).sort()).toEqual(createDeck(4).map(key).sort());
    expect(shoe).not.toEqual(createDeck(4));
  });

  it("names cards in words", () => {
    expect(cardLabel({ rank: "A", suit: "spades" })).toBe("Ace of spades");
    expect(cardLabel({ rank: "10", suit: "hearts" })).toBe("Ten of hearts");
  });
});

describe("random numbers", () => {
  it("the browser's generator stays in [0, 1)", () => {
    for (let i = 0; i < 1000; i++) {
      const x = cryptoRng();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("randomInt includes both ends and nothing outside", () => {
    expect(randomInt(3, 6, () => 0)).toBe(3);
    expect(randomInt(3, 6, () => 1 - 2 ** -32)).toBe(6);
  });

  it("shuffle leaves the original alone and puts every item everywhere equally often", () => {
    const rng = seededRng(5);
    const items = [0, 1, 2, 3];
    const firsts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) firsts[shuffle(items, rng)[0]!]!++;
    expect(items).toEqual([0, 1, 2, 3]);
    for (const n of firsts) expect(Math.abs(n - 1000)).toBeLessThan(120);
  });
});
