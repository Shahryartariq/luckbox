import { type Rng, cryptoRng, shuffle } from "../../shared/rng";

export const SIZE = 25;
export const MINE_OPTIONS = [3, 5, 10] as const;
export const STAKE = 10;
export const STARTING_POINTS = 100;

/** Ways to pick k of n tiles. Exact: every step is a whole number small enough to be stored exactly. */
function choose(n: number, k: number): number {
  let ways = 1;
  for (let i = 1; i <= k; i++) ways = (ways * (n - k + i)) / i;
  return ways;
}

/** Fair multiplier after `safe` safe picks with `mines` mines on the board. */
export function multiplier(mines: number, safe: number): number {
  return choose(SIZE, safe) / choose(SIZE - mines, safe);
}

/**
 * The multiplier in whole hundredths, rounded down. Worked out in whole numbers,
 * because 1.15 is stored as slightly less than 1.15 and would round down to 1.14.
 */
export function multiplierHundredths(mines: number, safe: number): number {
  return Math.floor((100 * choose(SIZE, safe)) / choose(SIZE - mines, safe));
}

/** Chance the next tile is safe. */
export function safeChance(mines: number, safe: number): number {
  return (SIZE - mines - safe) / (SIZE - safe);
}

const validSetup = (mines: number, stake: number): boolean =>
  Number.isInteger(mines) && mines >= 1 && mines < SIZE && Number.isInteger(stake) && stake > 0;

export type RoundStatus = "playing" | "busted" | "cashed";

export class MinesRound {
  readonly mineAt: ReadonlySet<number>;
  revealed = new Set<number>();
  status: RoundStatus = "playing";
  hit: number | null = null;

  constructor(
    readonly mines: number,
    readonly stake: number = STAKE,
    rng: Rng = cryptoRng,
  ) {
    if (!validSetup(mines, stake)) throw new Error("Bad mine count");
    const tiles = shuffle(
      Array.from({ length: SIZE }, (_, i) => i),
      rng,
    );
    this.mineAt = new Set(tiles.slice(0, mines));
  }

  get safeCount(): number {
    return this.revealed.size;
  }

  get multiplier(): number {
    return multiplierHundredths(this.mines, this.safeCount) / 100;
  }

  get nextMultiplier(): number {
    return multiplierHundredths(this.mines, this.safeCount + 1) / 100;
  }

  /** Points paid if you cash out now. */
  get payout(): number {
    return Math.floor((this.stake * multiplierHundredths(this.mines, this.safeCount)) / 100);
  }

  get cleared(): boolean {
    return this.safeCount === SIZE - this.mines;
  }

  reveal(tile: number): "safe" | "mine" {
    if (this.status !== "playing") throw new Error("Round is over");
    if (tile < 0 || tile >= SIZE || this.revealed.has(tile)) throw new Error("Bad tile");
    if (this.mineAt.has(tile)) {
      this.status = "busted";
      this.hit = tile;
      return "mine";
    }
    this.revealed.add(tile);
    if (this.cleared) this.status = "cashed";
    return "safe";
  }

  save(): { mines: number; stake: number; mineAt: number[]; revealed: number[]; status: RoundStatus; hit: number | null } {
    return { mines: this.mines, stake: this.stake, mineAt: [...this.mineAt], revealed: [...this.revealed], status: this.status, hit: this.hit };
  }

  /** Rebuilds a round from saved data, or returns null if the data isn't a valid round. */
  static restore(data: unknown): MinesRound | null {
    const d = data as Partial<ReturnType<MinesRound["save"]>> | null;
    if (!d || typeof d !== "object") return null;
    const tiles = (x: unknown): x is number[] =>
      Array.isArray(x) && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE) && new Set(x).size === x.length;
    if (typeof d.mines !== "number" || typeof d.stake !== "number" || !tiles(d.mineAt) || !tiles(d.revealed)) return null;
    if (!validSetup(d.mines, d.stake) || d.mineAt.length !== d.mines || d.revealed.some((t) => d.mineAt?.includes(t))) return null;
    if (d.status !== "playing" && d.status !== "busted" && d.status !== "cashed") return null;
    const round = new MinesRound(d.mines, d.stake);
    (round as { mineAt: ReadonlySet<number> }).mineAt = new Set(d.mineAt);
    round.revealed = new Set(d.revealed);
    round.status = d.status;
    round.hit = typeof d.hit === "number" ? d.hit : null;
    return round;
  }

  cashOut(): number {
    if (this.status !== "playing" || this.safeCount === 0) throw new Error("Can't cash out now");
    this.status = "cashed";
    return this.payout;
  }
}
