import { describe, expect, it } from "vitest";
import { seededRng } from "../../shared/rng";
import { MINE_OPTIONS, MinesRound, SIZE, STAKE, multiplier, safeChance } from "./logic";

describe("multiplier", () => {
  it("is fair: chance of surviving times multiplier is 1", () => {
    for (const mines of [3, 5, 10]) {
      let survive = 1;
      for (let safe = 0; safe < SIZE - mines; safe++) {
        survive *= safeChance(mines, safe);
        expect(survive * multiplier(mines, safe + 1)).toBeCloseTo(1, 10);
      }
    }
  });

  it("starts at 1x and grows", () => {
    expect(multiplier(3, 0)).toBe(1);
    expect(multiplier(3, 1)).toBeCloseTo(25 / 22);
    expect(multiplier(10, 2)).toBeGreaterThan(multiplier(3, 2));
  });
});

describe("MinesRound", () => {
  it("places the requested number of mines", () => {
    const r = new MinesRound(5, 10, seededRng(1));
    expect(r.mineAt.size).toBe(5);
  });

  it("busts on a mine and cashes out otherwise", () => {
    const r = new MinesRound(3, 10, seededRng(2));
    const safe = [...Array(SIZE).keys()].filter((i) => !r.mineAt.has(i));
    expect(() => r.cashOut()).toThrow();
    r.reveal(safe[0]!);
    r.reveal(safe[1]!);
    expect(r.payout).toBe(Math.floor(10 * r.multiplier));
    expect(r.cashOut()).toBeGreaterThan(10);
    expect(() => r.reveal(safe[2]!)).toThrow();

    const r2 = new MinesRound(3, 10, seededRng(2));
    expect(r2.reveal([...r2.mineAt][0]!)).toBe("mine");
    expect(r2.status).toBe("busted");
  });

  it("clearing every safe tile ends the round as a win", () => {
    const r = new MinesRound(10, 10, seededRng(3));
    for (let i = 0; i < SIZE; i++) if (!r.mineAt.has(i)) r.reveal(i);
    expect(r.status).toBe("cashed");
    expect(r.cleared).toBe(true);
  });

  it("saves and restores a round in progress", () => {
    const r = new MinesRound(5, 10, seededRng(6));
    const safe = [...Array(SIZE).keys()].filter((i) => !r.mineAt.has(i));
    r.reveal(safe[0]!);
    r.reveal(safe[1]!);
    const back = MinesRound.restore(JSON.parse(JSON.stringify(r.save())))!;
    expect(back.safeCount).toBe(2);
    expect([...back.mineAt].sort()).toEqual([...r.mineAt].sort());
    expect(back.payout).toBe(r.payout);
    expect(MinesRound.restore({ ...r.save(), mineAt: [1, 1, 2, 3, 4] })).toBeNull();
    expect(MinesRound.restore({ ...r.save(), revealed: [...r.mineAt].slice(0, 1) })).toBeNull();
    expect(MinesRound.restore(null)).toBeNull();
  });

  it("rejects repeat picks", () => {
    const r = new MinesRound(3, 10, seededRng(4));
    const safe = [...Array(SIZE).keys()].find((i) => !r.mineAt.has(i))!;
    r.reveal(safe);
    expect(() => r.reveal(safe)).toThrow();
  });
});

describe("rounding", () => {
  /** n choose k in whole numbers of any size, so there is no rounding to get wrong. */
  const choose = (n: number, k: number): bigint => {
    let top = 1n;
    let bottom = 1n;
    for (let i = 0; i < k; i++) {
      top *= BigInt(n - i);
      bottom *= BigInt(i + 1);
    }
    return top / bottom;
  };

  it("shows and pays the exact multiplier for every round you can play", () => {
    for (const mines of MINE_OPTIONS) {
      const round = new MinesRound(mines, STAKE, seededRng(mines));
      const safe = [...Array(SIZE).keys()].filter((i) => !round.mineAt.has(i));
      safe.forEach((tile, n) => {
        round.reveal(tile);
        const hundredths = (100n * choose(SIZE, n + 1)) / choose(SIZE - mines, n + 1);
        expect(round.multiplier, `${mines} mines, ${n + 1} safe`).toBe(Number(hundredths) / 100);
        expect(round.payout, `${mines} mines, ${n + 1} safe`).toBe(Number((BigInt(STAKE) * hundredths) / 100n));
      });
    }
  });
});

describe("damaged saves", () => {
  it.each([
    ["no mines", { mines: 0, mineAt: [] }],
    ["all mines", { mines: 25, mineAt: [...Array(25).keys()], revealed: [] }],
    ["half a mine", { mines: 2.5 }],
    ["no stake", { stake: 0 }],
    ["a stake that isn't a whole number", { stake: 0.5 }],
    ["a tile off the board", { revealed: [25] }],
  ])("rejects %s", (_, change) => {
    const good = { mines: 3, stake: 10, mineAt: [0, 1, 2], revealed: [5], status: "playing", hit: null };
    expect(MinesRound.restore(good)).not.toBeNull();
    expect(MinesRound.restore({ ...good, ...change })).toBeNull();
  });
});
