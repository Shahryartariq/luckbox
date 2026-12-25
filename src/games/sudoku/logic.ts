import { type Rng, cryptoRng, shuffle } from "../../shared/rng";

/** A board is 81 numbers, row by row. 0 means empty. */
export type Board = number[];

export const LEVELS = {
  easy: { clues: 40, label: "Easy" },
  medium: { clues: 32, label: "Medium" },
  hard: { clues: 26, label: "Hard" },
} as const;
export type Level = keyof typeof LEVELS;
/** Own keys only, so a damaged save can't pass off "toString" as a level. */
export const isLevel = (x: unknown): x is Level => typeof x === "string" && Object.hasOwn(LEVELS, x);

export const rowOf = (i: number): number => Math.floor(i / 9);
export const colOf = (i: number): number => i % 9;
export const boxOf = (i: number): number => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** For each cell, the 20 other cells in its row, column and box. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, i) => {
  const out: number[] = [];
  for (let j = 0; j < 81; j++) {
    if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) out.push(j);
  }
  return out;
});

export function peersOf(i: number): readonly number[] {
  return PEERS[i] ?? [];
}

export function canPlace(board: Board, i: number, n: number): boolean {
  return peersOf(i).every((p) => board[p] !== n);
}

const ALL = 0b1111111110;
/** The digits in a bitmask, where bit n stands for the number n. */
const DIGITS: readonly (readonly number[])[] = Array.from({ length: ALL + 1 }, (_, mask) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => (mask >> n) & 1),
);

/**
 * Searches for solutions, always filling the empty cell with the fewest options.
 * Stops at `limit` with that solution left on the board, and returns how many it found.
 * Tries numbers in random order when an rng is given.
 */
function search(board: Board, limit: number, rng?: Rng): number {
  // The numbers already used in each row, column and box, as bitmasks.
  const used = new Uint16Array(27);
  const units = (i: number): [number, number, number] => [rowOf(i), 9 + colOf(i), 18 + boxOf(i)];
  const flip = (i: number, n: number): void => {
    for (const u of units(i)) used[u] = (used[u] ?? 0) ^ (1 << n);
  };
  const free = (i: number): readonly number[] => {
    let taken = 0;
    for (const u of units(i)) taken |= used[u] ?? 0;
    return DIGITS[ALL & ~taken] ?? [];
  };
  const open: number[] = [];
  for (let i = 0; i < 81; i++) {
    const n = board[i] ?? 0;
    if (n === 0) open.push(i);
    else if (!free(i).includes(n)) return 0;
    else flip(i, n);
  }

  let found = 0;
  const step = (): boolean => {
    let best = -1;
    let options: readonly number[] = [];
    for (const i of open) {
      if (board[i] !== 0) continue;
      const here = free(i);
      if (here.length === 0) return false;
      if (best === -1 || here.length < options.length) {
        best = i;
        options = here;
        if (here.length === 1) break;
      }
    }
    if (best === -1) return ++found >= limit;
    for (const n of rng ? shuffle(options, rng) : options) {
      board[best] = n;
      flip(best, n);
      if (step()) return true;
      flip(best, n);
    }
    board[best] = 0;
    return false;
  };
  step();
  return found;
}

/** Counts solutions, stopping once `limit` is reached. */
export function countSolutions(board: Board, limit = 2): number {
  return search([...board], limit);
}

export function solve(board: Board): Board | null {
  const b = [...board];
  return search(b, 1) ? b : null;
}

export interface Puzzle {
  puzzle: Board;
  solution: Board;
  level: Level;
}

const clueCount = (board: Board): number => board.filter(Boolean).length;

/**
 * Makes a puzzle with exactly one solution. Some boards can't get down to the level's
 * number of clues, so it tries a few and keeps the one that comes closest.
 */
export function generate(level: Level, rng: Rng = cryptoRng): Puzzle {
  let best = carve(level, rng);
  for (let i = 1; i < 12 && clueCount(best.puzzle) > LEVELS[level].clues + 2; i++) {
    const next = carve(level, rng);
    if (clueCount(next.puzzle) < clueCount(best.puzzle)) best = next;
  }
  return best;
}

/** Fills a board, then removes clues in symmetric pairs while there is still only one solution. */
function carve(level: Level, rng: Rng): Puzzle {
  const solution: Board = Array(81).fill(0);
  search(solution, 1, rng);
  const puzzle = [...solution];
  const target = LEVELS[level].clues;
  let clues = 81;
  for (const i of shuffle([...Array(41).keys()], rng)) {
    if (clues <= target) break;
    const j = 80 - i;
    const pair = i === j ? [i] : [i, j];
    if (clues - pair.length < target - 1) continue;
    const saved = pair.map((k) => puzzle[k] ?? 0);
    pair.forEach((k) => (puzzle[k] = 0));
    if (countSolutions(puzzle) === 1) clues -= pair.length;
    else pair.forEach((k, n) => (puzzle[k] = saved[n] ?? 0));
  }
  return { puzzle, solution, level };
}

/** Cells whose value repeats in their row, column or box. */
export function conflicts(board: Board): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = board[i];
    if (!v) continue;
    for (const p of peersOf(i)) {
      if (board[p] === v) {
        out.add(i);
        out.add(p);
      }
    }
  }
  return out;
}

export function isSolved(board: Board, solution: Board): boolean {
  return board.every((v, i) => v === solution[i]);
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Everything needed to carry on after a reload. */
export interface SavedSudoku {
  puzzle: Board;
  solution: Board;
  values: Board;
  /** Pencil marks as a bitmask per cell: bit n set means n is noted. */
  notes: number[];
  level: Level;
  elapsed: number;
  hints: number;
  done: boolean;
}

const isBoard = (b: unknown): b is Board =>
  Array.isArray(b) && b.length === 81 && b.every((v) => Number.isInteger(v) && v >= 0 && v <= 9);

/** Checks a saved puzzle. Returns null if it is finished, damaged or could never be solved. */
export function restoreSudoku(data: unknown): SavedSudoku | null {
  const d = data as Partial<Record<keyof SavedSudoku, unknown>> | null;
  if (!d || typeof d !== "object" || d.done === true || !isLevel(d.level)) return null;
  const { puzzle, solution, values, notes } = d;
  if (!isBoard(puzzle) || !isBoard(solution) || !isBoard(values)) return null;
  if (solution.includes(0) || conflicts(solution).size > 0 || puzzle.some((v, i) => v !== 0 && v !== solution[i])) return null;
  const current = values.map((v, i) => puzzle[i] || v);
  if (isSolved(current, solution)) return null;
  const count = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
  return {
    puzzle,
    solution,
    values: current,
    notes: current.map((v, i) => (v === 0 && Array.isArray(notes) ? count(notes[i]) & ALL : 0)),
    level: d.level,
    elapsed: count(d.elapsed),
    hints: count(d.hints),
    done: false,
  };
}
