import { describe, expect, it } from "vitest";
import { seededRng } from "../../shared/rng";
import { type Board, type Cell, type Mark, TicTacToe, bestMoves, cpuMove, emptyBoard, finishingMove, isLevel, openCells, other, winner } from "./logic";

const b = (s: string): Board => [...s].map((c): Cell => (c === "X" || c === "O" ? c : null));

describe("rules", () => {
  it("finds every winning line", () => {
    expect(winner(b("XXX......"))?.line).toEqual([0, 1, 2]);
    expect(winner(b("O..O..O.."))?.mark).toBe("O");
    expect(winner(b("X...X...X"))?.line).toEqual([0, 4, 8]);
    expect(winner(b("..O.O.O.."))?.line).toEqual([2, 4, 6]);
    expect(winner(b("XOXXOOOXX"))).toBeNull();
  });

  it("finds a finishing move", () => {
    expect(finishingMove(b("XX.......") , "X")).toBe(2);
    expect(finishingMove(b("XX.......") , "O")).toBeNull();
  });
});

describe("computer", () => {
  it("hard takes a win and blocks a loss", () => {
    expect(bestMoves(b("OO.XX...."), "O")).toEqual([2]);
    expect(bestMoves(b("XX..O...."), "O")).toEqual([2]);
  });

  /** Plays every possible game where you move anywhere and the computer answers. */
  function worstCase(level: "hard" | "medium", starter: Mark): { losses: number; games: number } {
    let losses = 0;
    let games = 0;
    const rng = seededRng(1);
    const explore = (board: Board, turn: Mark): void => {
      const w = winner(board);
      if (w || openCells(board).length === 0) {
        games++;
        if (w?.mark === "X") losses++;
        return;
      }
      if (turn === "X") {
        for (const i of openCells(board)) {
          const next = [...board];
          next[i] = "X";
          explore(next, "O");
        }
      } else {
        const next = [...board];
        next[cpuMove(board, "O", level, rng)] = "O";
        explore(next, "X");
      }
    };
    explore(emptyBoard(), starter);
    return { losses, games };
  }

  it("hard never loses, whoever starts", () => {
    for (const starter of ["X", "O"] as const) {
      const { losses, games } = worstCase("hard", starter);
      expect(games).toBeGreaterThan(50);
      expect(losses).toBe(0);
    }
  });

  it("medium can be beaten, easy plays only legal moves", () => {
    expect(worstCase("medium", "X").losses).toBeGreaterThan(0);
    const rng = seededRng(3);
    for (let t = 0; t < 200; t++) {
      const board = b("XO.X.O..X");
      const i = cpuMove(board, "O", "easy", rng);
      expect(board[i]).toBeNull();
    }
  });
});

describe("TicTacToe", () => {
  it("plays a full game and reports the winner", () => {
    const g = new TicTacToe("duo");
    for (const i of [0, 3, 1, 4, 2]) g.play(i);
    expect(g.result).toMatchObject({ status: "won", mark: "X", line: [0, 1, 2] });
    expect(g.canPlay(5)).toBe(false);
    expect(() => g.play(5)).toThrow();
  });

  it("reports a draw", () => {
    const g = new TicTacToe("duo");
    for (const i of [0, 1, 2, 4, 3, 5, 7, 6, 8]) g.play(i);
    expect(g.result.status).toBe("draw");
  });

  it("the computer moves as O when it starts", () => {
    const g = new TicTacToe("hard", "O");
    g.cpuTurn(seededRng(2));
    expect(g.board.filter(Boolean)).toEqual(["O"]);
    expect(g.turn).toBe("X");
    expect(() => g.cpuTurn()).toThrow();
  });

  it("saves and restores, rejecting impossible boards", () => {
    const g = new TicTacToe("medium", "X");
    g.play(4);
    const back = TicTacToe.restore(JSON.parse(JSON.stringify(g.save())))!;
    expect(back.board).toEqual(g.board);
    expect(back.turn).toBe("O");
    expect(TicTacToe.restore({ board: b("XX......."), turn: "O", level: "easy", starter: "X" })).toBeNull();
    expect(TicTacToe.restore({ board: b("X........"), turn: "X", level: "easy", starter: "X" })).toBeNull();
    expect(TicTacToe.restore({ board: b("X........"), turn: "O", level: "silly", starter: "X" })).toBeNull();
    expect(TicTacToe.restore(null)).toBeNull();
    expect(other("X")).toBe("O");
  });
});

describe("remembering boards", () => {
  /** The plain search: no memory, so slow but easy to trust. */
  function slowBest(board: Board, me: Mark): number[] {
    const value = (mark: Mark, depth: number): number => {
      const w = winner(board);
      if (w) return w.mark === me ? 10 - depth : depth - 10;
      const scores = openCells(board).map((i) => {
        board[i] = mark;
        const s = value(other(mark), depth + 1);
        board[i] = null;
        return s;
      });
      if (scores.length === 0) return 0;
      return mark === me ? Math.max(...scores) : Math.min(...scores);
    };
    const scored = openCells(board).map((i) => {
      board[i] = me;
      const s = value(other(me), 1);
      board[i] = null;
      return [i, s] as const;
    });
    const top = Math.max(...scored.map(([, s]) => s));
    return scored.filter(([, s]) => s === top).map(([i]) => i);
  }

  it("finds the same best moves as the plain search on every board from the fourth move on", () => {
    const seen = new Set<string>();
    const different: string[] = [];
    const visit = (board: Board, turn: Mark): void => {
      const key = turn + board.map((c) => c ?? "-").join("");
      if (seen.has(key) || winner(board) || openCells(board).length === 0) return;
      seen.add(key);
      // Emptier boards take the plain search too long. "Never loses" above covers those.
      if (openCells(board).length <= 6 && String(bestMoves(board, turn)) !== String(slowBest([...board], turn))) different.push(key);
      for (const i of openCells(board)) {
        const next = [...board];
        next[i] = turn;
        visit(next, other(turn));
      }
    };
    visit(emptyBoard(), "X");
    visit(emptyBoard(), "O");
    expect(different).toEqual([]);
    expect(seen.size).toBeGreaterThan(8000);
  });

  it("only knows real levels", () => {
    expect(isLevel("hard")).toBe(true);
    for (const x of ["toString", "constructor", "", null, 3]) expect(isLevel(x)).toBe(false);
    expect(TicTacToe.restore({ board: b("X........"), turn: "O", level: "toString", starter: "X" })).toBeNull();
  });

  it("medium always blocks a line you are about to finish", () => {
    for (let seed = 0; seed < 50; seed++) expect(cpuMove(b("XX..O...."), "O", "medium", seededRng(seed))).toBe(2);
  });
});
