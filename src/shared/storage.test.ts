import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Enough of localStorage for these tests. `broken` makes every call throw, as a blocked browser does. */
class FakeStorage {
  data = new Map<string, string>();
  broken = false;
  full = false;
  private check(fails: boolean): void {
    if (fails) throw new DOMException("no", "QuotaExceededError");
  }
  getItem(key: string): string | null {
    this.check(this.broken);
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.check(this.broken || this.full);
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.check(this.broken);
    this.data.delete(key);
  }
}

let disk: FakeStorage;
/** A fresh copy of the module, like opening the page in another tab. */
const openTab = async () => {
  vi.resetModules();
  return import("./storage");
};

beforeEach(() => {
  disk = new FakeStorage();
  vi.stubGlobal("localStorage", disk);
});
afterEach(() => vi.unstubAllGlobals());

describe("load", () => {
  const fallback = { chips: 100, level: "easy", seen: false };

  it("returns a copy of the fallback when nothing is saved", async () => {
    const { load } = await openTab();
    const value = load("game", fallback);
    expect(value).toEqual(fallback);
    expect(value).not.toBe(fallback);
  });

  it("keeps known fields of the right type and ignores the rest", async () => {
    const { load } = await openTab();
    disk.data.set("luckbox:game", JSON.stringify({ chips: "lots", level: "hard", seen: null, extra: 1 }));
    expect(load("game", fallback)).toEqual({ chips: 100, level: "hard", seen: false });
  });

  it("survives data that isn't an object, or isn't JSON", async () => {
    const { load, loadRaw } = await openTab();
    for (const raw of ["", "null", "7", '"text"', "{oops", "[]"]) {
      disk.data.set("luckbox:game", raw);
      expect(load("game", fallback)).toEqual(fallback);
    }
    disk.data.set("luckbox:game", "{oops");
    expect(loadRaw("game")).toBeNull();
  });
});

describe("saving", () => {
  it("round-trips and removes", async () => {
    const { loadRaw, remove, save } = await openTab();
    save("game", { a: [1, 2] });
    expect(loadRaw("game")).toEqual({ a: [1, 2] });
    remove("game");
    expect(loadRaw("game")).toBeNull();
  });

  it("stays quiet when storage is blocked or full", async () => {
    const { changedElsewhere, load, remove, save } = await openTab();
    save("game", { a: 1 });
    disk.full = true;
    save("game", { a: 2 });
    expect(load("game", { a: 0 })).toEqual({ a: 1 });
    expect(changedElsewhere()).toBe(false);
    disk.broken = true;
    save("game", { a: 3 });
    remove("game");
    expect(load("game", { a: 0 })).toEqual({ a: 0 });
    expect(changedElsewhere()).toBe(false);
  });
});

describe("two tabs", () => {
  it("an old tab can't overwrite what a newer one saved, in any of its keys", async () => {
    disk.data.set("luckbox:stats", '{"chips":100}');
    const old = await openTab();
    old.load("stats", { chips: 0 });
    old.loadRaw("table");
    const refused = vi.fn();
    old.onSaveConflict(refused);

    const newer = await openTab();
    newer.load("stats", { chips: 0 });
    newer.save("stats", { chips: 900 });

    old.save("table", { phase: "player" });
    old.save("stats", { chips: 50 });
    old.remove("stats");
    expect(disk.data.get("luckbox:stats")).toBe('{"chips":900}');
    expect(disk.data.has("luckbox:table")).toBe(false);
    expect(refused).toHaveBeenCalledTimes(3);
    expect(old.changedElsewhere()).toBe(true);
    expect(newer.changedElsewhere()).toBe(false);
  });

  it("settings always save, because the last choice should win", async () => {
    const old = await openTab();
    old.load("settings", { sound: true });
    const newer = await openTab();
    newer.save("settings", { sound: false });
    old.save("settings", { sound: true });
    expect(disk.data.get("luckbox:settings")).toBe('{"sound":true}');
    expect(old.changedElsewhere()).toBe(false);
  });
});
