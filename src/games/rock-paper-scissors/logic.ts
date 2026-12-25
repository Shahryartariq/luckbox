import { type Rng, cryptoRng } from "../../shared/rng";

export const MOVES = ["rock", "paper", "scissors"] as const;
export type Move = (typeof MOVES)[number];
export type RoundResult = "win" | "lose" | "draw";

const BEATS: Record<Move, Move> = { rock: "scissors", paper: "rock", scissors: "paper" };

export function judge(you: Move, cpu: Move): RoundResult {
  if (you === cpu) return "draw";
  return BEATS[you] === cpu ? "win" : "lose";
}

export function randomMove(rng: Rng = cryptoRng): Move {
  return MOVES[Math.floor(rng() * MOVES.length)] as Move;
}

/** One round: your move, then the computer's. */
export type Round = readonly [you: Move, cpu: Move];

export interface Match {
  you: number;
  cpu: number;
  /** Rounds needed to win the match. */
  target: number;
  rounds: number;
  /** Every round of this match, oldest first. */
  log: Round[];
}

export function newMatch(target = 3): Match {
  return { you: 0, cpu: 0, target, rounds: 0, log: [] };
}

export function matchWinner(match: Match): "you" | "cpu" | null {
  if (match.you >= match.target) return "you";
  if (match.cpu >= match.target) return "cpu";
  return null;
}

/** Plays one round and returns the updated match. Throws if the match is already over. */
export function playRound(match: Match, you: Move, cpu: Move): { match: Match; result: RoundResult } {
  if (matchWinner(match)) throw new Error("Match is over");
  const result = judge(you, cpu);
  return {
    result,
    match: {
      ...match,
      rounds: match.rounds + 1,
      log: [...match.log, [you, cpu]],
      you: match.you + (result === "win" ? 1 : 0),
      cpu: match.cpu + (result === "lose" ? 1 : 0),
    },
  };
}

/**
 * Rebuilds a saved match by playing its rounds again. Returns null for data that isn't
 * a match in progress. Matches saved before rounds were kept have a score but no list.
 */
export function restoreMatch(data: unknown): Match | null {
  const d = data as Partial<Match> | null;
  if (!d || typeof d !== "object" || d.target !== 3) return null;
  const isMove = (x: unknown): x is Move => (MOVES as readonly unknown[]).includes(x);
  let match = newMatch(d.target);
  if (Array.isArray(d.log)) {
    for (const round of d.log as unknown[]) {
      if (!Array.isArray(round) || !isMove(round[0]) || !isMove(round[1]) || matchWinner(match)) return null;
      match = playRound(match, round[0], round[1]).match;
    }
  } else {
    const count = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;
    if (!count(d.you) || !count(d.cpu) || !count(d.rounds) || d.rounds < d.you + d.cpu) return null;
    match = { ...match, you: d.you, cpu: d.cpu, rounds: d.rounds };
  }
  return match.rounds > 0 && !matchWinner(match) ? match : null;
}
