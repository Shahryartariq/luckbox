import { load, save } from "./storage";

/** Choices that apply to every page. Remembered, and kept in step with other tabs. */
export interface Settings {
  sound: boolean;
  /** Letter and number keys as shortcuts. Arrow keys, Enter and Backspace always work. */
  shortcuts: boolean;
}

const DEFAULTS: Settings = { sound: true, shortcuts: true };
let settings = load("settings", DEFAULTS);
const listeners = new Set<(settings: Settings) => void>();

export const getSettings = (): Readonly<Settings> => settings;

export function changeSettings(change: Partial<Settings>): void {
  settings = { ...settings, ...change };
  save("settings", settings);
  listeners.forEach((fn) => fn(settings));
}

/** Runs `fn` now and after every change. */
export function onSettings(fn: (settings: Settings) => void): void {
  listeners.add(fn);
  fn(settings);
}

/** Reads the saved settings again, for a page restored by Back or a change made in another tab. */
export function reloadSettings(): void {
  settings = load("settings", settings);
  listeners.forEach((fn) => fn(settings));
}
