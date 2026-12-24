import { describe, expect, it } from "vitest";
import { seededRng } from "../../shared/rng";
import { LEVELS, type Level, PEERS, boxOf, conflicts, countSolutions, formatTime, generate, isSolved, restoreSudoku, solve } from "./logic";

const isValidSolution = (b: number[]): boolean =>
  b.every((v, i) => v >= 1 && v <= 9 && PEERS[i]!.every((p) => b[p] !== v));

describe("sudoku helpers", () => {
  it("every cell has 20 peers", () => {
    expect(PEERS.every((p) => p.length === 20)).toBe(true);
    expect(boxOf(0)).toBe(0);
    expect(boxOf(80)).toBe(8);
    expect(boxOf(40)).toBe(4);
  });

  it("finds conflicts", () => {
    const b = Array(81).fill(0);
    b[0] = 5;
    b[8] = 5;
    b[40] = 5;
    expect([...conflicts(b)].sort((x, y) => x - y)).toEqual([0, 8]);
  });

  it("formats time", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(75)).toBe("1:15");
    expect(formatTime(3600)).toBe("60:00");
  });
});

describe("generate", () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    it(`${level} puzzles have one solution and the right number of clues`, () => {
      for (let seed = 0; seed < 4; seed++) {
        const { puzzle, solution } = generate(level, seededRng(seed * 31 + level.length));
        expect(isValidSolution(solution)).toBe(true);
        expect(puzzle.every((v, i) => v === 0 || v === solution[i])).toBe(true);
        expect(countSolutions(puzzle)).toBe(1);
        const clues = puzzle.filter(Boolean).length;
        expect(clues).toBeGreaterThanOrEqual(LEVELS[level].clues - 1);
        expect(clues).toBeLessThanOrEqual(LEVELS[level].clues + 2);
        expect(solve(puzzle)).toEqual(solution);
      }
    });
  }

  it("is symmetric", () => {
    const { puzzle } = generate("medium", seededRng(99));
    for (let i = 0; i < 81; i++) expect(puzzle[i] === 0).toBe(puzzle[80 - i] === 0);
  });

  it("isSolved compares with the solution", () => {
    const { puzzle, solution } = generate("easy", seededRng(5));
    expect(isSolved(puzzle, solution)).toBe(false);
    expect(isSolved([...solution], solution)).toBe(true);
  });
});

describe("solver", () => {
  const read = (s: string): number[] => [...s].map(Number);
  // A well-known puzzle and its published solution (Wikipedia, "Sudoku").
  const known = read("530070000600195000098000060800060003400803001700020006060000280000419005000080079");
  const answer = read("534678912672195348198342567859761423426853791713924856961537284287419635345286179");

  it("solves a published puzzle", () => {
    expect(solve(known)).toEqual(answer);
    expect(countSolutions(known)).toBe(1);
  });

  it("counts more than one solution, up to the limit", () => {
    expect(countSolutions(Array(81).fill(0))).toBe(2);
    expect(countSolutions(Array(81).fill(0), 5)).toBe(5);
  });

  it("finds none when two clues clash or a cell has no option left", () => {
    const clash = Array(81).fill(0);
    clash[0] = clash[1] = 5;
    expect(countSolutions(clash)).toBe(0);
    expect(solve(clash)).toBeNull();
    const stuck = [1, 2, 3, 4, 5, 6, 7, 8, ...Array(73).fill(0)];
    stuck[17] = 9;
    expect(solve(stuck)).toBeNull();
  });

  it("leaves the board it is given alone", () => {
    const before = [...known];
    solve(known);
    countSolutions(known);
    expect(known).toEqual(before);
  });
});

describe("difficulty", () => {
  it("hard puzzles get down to the clues a hard puzzle should have", () => {
    for (let seed = 0; seed < 30; seed++) {
      const clues = generate("hard", seededRng(seed)).puzzle.filter(Boolean).length;
      expect(clues, `seed ${seed}`).toBeLessThanOrEqual(LEVELS.hard.clues + 2);
    }
  });
});

describe("restoreSudoku", () => {
  const { puzzle, solution } = generate("easy", seededRng(7));
  const good = { puzzle, solution, values: puzzle, notes: Array(81).fill(0), level: "easy", elapsed: 61, hints: 1, done: false };
  const gap = puzzle.indexOf(0);
  const given = puzzle.findIndex(Boolean);
  const put = (board: number[], i: number, n: number): number[] => board.map((v, k) => (k === i ? n : v));

  it("brings back a puzzle in progress", () => {
    const saved = { ...good, values: put(puzzle, gap, 5), notes: put(good.notes, gap + 1, 0b1010) };
    expect(restoreSudoku(JSON.parse(JSON.stringify(saved)))).toMatchObject({ values: saved.values, elapsed: 61, hints: 1, level: "easy" });
  });

  it("puts the given numbers back and cleans up notes and times", () => {
    const back = restoreSudoku({ ...good, values: put(puzzle, given, 0), notes: put(good.notes, gap, 0xffff), elapsed: -3, hints: "two" });
    expect(back?.values).toEqual(puzzle);
    expect(back?.notes[gap]).toBe(0b1111111110);
    expect(back).toMatchObject({ elapsed: 0, hints: 0 });
    expect(restoreSudoku({ ...good, notes: [] })?.notes).toHaveLength(81);
  });

  it.each([
    ["nothing", null],
    ["a finished puzzle", { ...good, done: true }],
    ["a solved board not marked as done", { ...good, values: solution }],
    ["an unknown level", { ...good, level: "toString" }],
    ["a short board", { ...good, values: [1, 2] }],
    ["a solution with a gap", { ...good, solution: put(solution, gap, 0) }],
    ["a solution that breaks the rules", { ...good, solution: Array(81).fill(1) }],
    ["clues that don't match the solution", { ...good, puzzle: put(puzzle, given, (puzzle[given]! % 9) + 1) }],
  ])("rejects %s", (_, data) => expect(restoreSudoku(data)).toBeNull());
});
