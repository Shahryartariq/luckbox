import { describe, expect, it } from "vitest";
import { seededRng } from "../../shared/rng";
import { MOVES, judge, matchWinner, newMatch, playRound, randomMove, restoreMatch } from "./logic";

describe("judge", () => {
  it("covers every pairing", () => {
    expect(judge("rock", "scissors")).toBe("win");
    expect(judge("paper", "rock")).toBe("win");
    expect(judge("scissors", "paper")).toBe("win");
    expect(judge("scissors", "rock")).toBe("lose");
    expect(judge("rock", "paper")).toBe("lose");
    expect(judge("paper", "scissors")).toBe("lose");
    for (const m of MOVES) expect(judge(m, m)).toBe("draw");
  });
});

describe("match", () => {
  it("ends when one side reaches the target, draws don't score", () => {
    let m = newMatch(3);
    m = playRound(m, "rock", "rock").match;
    expect(m).toMatchObject({ you: 0, cpu: 0, rounds: 1 });
    m = playRound(m, "rock", "scissors").match;
    m = playRound(m, "rock", "paper").match;
    m = playRound(m, "paper", "rock").match;
    expect(matchWinner(m)).toBeNull();
    m = playRound(m, "scissors", "paper").match;
    expect(matchWinner(m)).toBe("you");
    expect(() => playRound(m, "rock", "rock")).toThrow();
  });

  it("random moves cover all three options", () => {
    const rng = seededRng(7);
    const seen = new Set(Array.from({ length: 60 }, () => randomMove(rng)));
    expect(seen.size).toBe(3);
  });
});

describe("restoreMatch", () => {
  const copy = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

  it("brings back the score and every round", () => {
    let m = newMatch();
    m = playRound(m, "rock", "rock").match;
    m = playRound(m, "rock", "scissors").match;
    expect(restoreMatch(copy(m))).toEqual(m);
    expect(m.log).toEqual([["rock", "rock"], ["rock", "scissors"]]);
  });

  it("keeps the score of a match saved before rounds were kept", () => {
    expect(restoreMatch({ you: 2, cpu: 1, target: 3, rounds: 4 })).toEqual({ you: 2, cpu: 1, target: 3, rounds: 4, log: [] });
  });

  it("goes by the rounds, not an edited score", () => {
    expect(restoreMatch({ you: 2, cpu: 0, target: 3, rounds: 1, log: [["rock", "paper"]] })).toMatchObject({ you: 0, cpu: 1, rounds: 1 });
  });

  it("rejects matches that are over, empty or damaged", () => {
    const won = ["rock", "scissors"];
    for (const bad of [
      null, 5, {}, newMatch(),
      { target: 3, log: [won, won, won] },
      { target: 3, log: [won, won, won, won] },
      { target: 3, log: [["rock", "well"]] },
      { target: 3, log: [null] },
      { target: 9, log: [won] },
      { you: 3, cpu: 0, target: 3, rounds: 3 },
      { you: -1, cpu: 0, target: 3, rounds: 1 },
      { you: 2, cpu: 2, target: 3, rounds: 1 },
    ]) expect(restoreMatch(bad), JSON.stringify(bad)).toBeNull();
  });
});
