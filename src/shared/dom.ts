import { getSettings } from "./settings";

/** Returns the element with this id, or throws so a broken page fails loudly in development. */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Waits, or resolves at once when the user prefers reduced motion. */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, prefersReducedMotion() ? 0 : ms));
}

/**
 * True when a key press should be left alone: you are typing, holding a modifier,
 * or have turned letter and number shortcuts off. Pass `keepNumbers` when a board
 * cell has focus and the number is meant for it.
 */
export function ignoreKey(event: KeyboardEvent, keepNumbers = false): boolean {
  const target = event.target as HTMLElement | null;
  return (
    event.metaKey || event.ctrlKey || event.altKey ||
    !!target?.closest("input, textarea, select, [contenteditable='true']") ||
    (!getSettings().shortcuts && (keepNumbers ? /^[a-z]$/i : /^[a-z0-9]$/i).test(event.key))
  );
}

/** Registers shortcuts, matched case-insensitively against event.key. Holding a key counts as one press. */
export function shortcuts(map: Record<string, () => void>): void {
  document.addEventListener("keydown", (event) => {
    const fn = map[event.key.toLowerCase()];
    if (!fn || ignoreKey(event)) return;
    event.preventDefault();
    if (!event.repeat) fn();
  });
}

/**
 * Makes a grid of buttons a single Tab stop, with arrow keys to move between them.
 * Returns a function that sets which button the Tab key reaches.
 */
export function arrowKeyGrid(cells: readonly HTMLElement[], columns: number): (index: number) => void {
  const setStop = (index: number): void => cells.forEach((cell, i) => (cell.tabIndex = i === index ? 0 : -1));
  const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  cells.forEach((cell, i) => {
    cell.addEventListener("focus", () => setStop(i));
    cell.addEventListener("keydown", (event) => {
      const step = steps[event.key];
      if (!step || ignoreKey(event)) return;
      event.preventDefault();
      const next = i + step;
      const leavesRow = Math.abs(step) === 1 && Math.floor(next / columns) !== Math.floor(i / columns);
      if (!leavesRow) cells[next]?.focus();
    });
  });
  return setStop;
}

/**
 * Fills a box with one button per option and returns a function that marks the
 * chosen one. The buttons are made once and only updated, so using one keeps focus.
 */
export function makeChoices<T>(
  box: HTMLElement,
  options: readonly T[],
  setUp: (button: HTMLButtonElement, option: T) => void,
  onPick: (option: T) => void,
): (chosen: T, isDisabled?: (option: T) => boolean) => void {
  const buttons = options.map((option) => {
    const button = document.createElement("button");
    button.type = "button";
    setUp(button, option);
    button.addEventListener("click", () => onPick(option));
    return button;
  });
  box.replaceChildren(...buttons);
  return (chosen, isDisabled = () => false) => {
    options.forEach((option, i) => {
      const button = buttons[i];
      if (!button) return;
      button.setAttribute("aria-pressed", String(option === chosen));
      button.disabled = isDisabled(option);
    });
  };
}

/** Restarts a CSS animation class on an element. */
export function pulse(el: HTMLElement, className: string): void {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

/**
 * Guards actions that would throw away a game in progress. The first call explains
 * what will happen via `warn`; the same action again within 3 seconds goes ahead.
 */
export function makeAbandonGuard(inProgress: () => boolean, warn: (message: string) => void) {
  let armedKey: string | null = null;
  let timer: number | undefined;
  return (key: string, message: string, action: () => void): void => {
    if (!inProgress() || armedKey === key) {
      window.clearTimeout(timer);
      armedKey = null;
      action();
      return;
    }
    armedKey = key;
    warn(message);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (armedKey = null), 3000);
  };
}

/** True when a keyboard shortcut should be ignored because the user is typing or holding a modifier. */
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return (
    event.metaKey || event.ctrlKey || event.altKey ||
    !!target?.closest("input, textarea, select, [contenteditable='true']")
  );
}
