import "../styles/fonts.css";
import "../styles/base.css";
import { $ } from "./dom";
import { getGame } from "./games";
import { changeSettings, getSettings, onSettings, reloadSettings } from "./settings";
import { changedElsewhere, onSaveConflict } from "./storage";
import { initThemeSwitch } from "./theme";

/** Shared setup for every game page. */
export function initGamePage(slug: string): void {
  const game = getGame(slug);
  document.body.dataset.color = game.color;
  initTopbar();
  initShortcutsToggle();
  followOtherTabs();
}

/** The theme switch and sound toggle shared by every page. */
export function initTopbar(): void {
  initThemeSwitch();
  initSoundToggle();
  window.addEventListener("storage", (event) => {
    if (event.key === "luckbox:settings" || event.key === null) reloadSettings();
  });
  // Going back can show this page exactly as it was left, before a change made on another page.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) reloadSettings();
  });
  // Holding Enter must not press a button or send a form again and again.
  document.addEventListener("keydown", (event) => {
    if (event.repeat && event.key === "Enter" && (event.target as HTMLElement).closest("button, input")) event.preventDefault();
  });
}

function initSoundToggle(): void {
  const btn = $<HTMLButtonElement>("sound-toggle");
  btn.addEventListener("click", () => changeSettings({ sound: !getSettings().sound }));
  onSettings(({ sound }) => {
    btn.setAttribute("aria-pressed", String(sound));
    btn.textContent = sound ? "Sound on" : "Sound off";
  });
}

/** Turns letter and number shortcuts off for people whose speech input or tremor presses them by accident. */
function initShortcutsToggle(): void {
  const btn = $<HTMLButtonElement>("shortcuts-toggle");
  btn.addEventListener("click", () => changeSettings({ shortcuts: !getSettings().shortcuts }));
  onSettings(({ shortcuts }) => {
    btn.textContent = `Turn letter and number shortcuts ${shortcuts ? "off" : "on"}`;
  });
}

/** Loads this game again once you come back to a tab whose saved game or stats were changed in another one. */
function followOtherTabs(): void {
  const catchUp = (): void => {
    if (changedElsewhere()) window.location.reload();
  };
  window.addEventListener("focus", catchUp);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) catchUp();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) catchUp();
  });
  // A tab in the background waits for you to come back, so two tabs can't keep reloading each other.
  onSaveConflict(() => {
    if (document.hasFocus()) window.setTimeout(catchUp);
  });
}

export interface StatItem {
  label: string;
  value: string | number;
}

/** Renders the stats stub on the side of the game ticket. */
export function renderStats(items: StatItem[]): void {
  const list = $("stats");
  list.replaceChildren(
    ...items.map(({ label, value }) => {
      const wrap = document.createElement("div");
      wrap.className = "stat";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = String(value);
      if (typeof value === "string" && !/^[\d.,×]+$/.test(value)) dd.className = "stat__text";
      wrap.append(dt, dd);
      return wrap;
    }),
  );
}

/** Wires the "Reset stats" button with a two-step confirm (no browser dialog). */
export function initReset(onReset: () => void): void {
  const btn = $<HTMLButtonElement>("reset-stats");
  let armed = false;
  let timer: number | undefined;
  const show = (text: string, ms: number): void => {
    btn.textContent = text;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      armed = false;
      btn.textContent = "Reset stats";
    }, ms);
  };
  btn.addEventListener("click", () => {
    armed = !armed;
    if (armed) {
      show("Click again to reset", 3000);
      return;
    }
    onReset();
    show("Stats reset", 1500);
  });
}

/** Announces a result to screen readers and shows it in the status line. */
export function announce(text: string, tone: "win" | "lose" | "push" | "info" = "info"): void {
  const el = $("status");
  el.textContent = text;
  el.dataset.tone = tone;
}
