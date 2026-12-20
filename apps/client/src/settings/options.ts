import type { KeyLayout } from "../input/keys.ts";

export interface Options {
  music: number; // 0..10
  sfx: number; // 0..10
  shake: boolean;
  keys: KeyLayout;
}

export const DEFAULT_KEYS: KeyLayout = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  bomb: ["Space"],
  action: ["ShiftLeft", "ShiftRight"],
};

const KEY = "vb-options";
const DEFAULTS: Options = { music: 6, sfx: 8, shake: true, keys: DEFAULT_KEYS };

let current: Options = load();

function load(): Options {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Options> | null;
    return { ...DEFAULTS, ...raw, keys: { ...DEFAULT_KEYS, ...raw?.keys } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function options(): Options {
  return current;
}

export function setOptions(patch: Partial<Options>): void {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  for (const fn of listeners) fn(current);
}

const listeners = new Set<(o: Options) => void>();
export function onOptions(fn: (o: Options) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Short label for a KeyboardEvent.code, for the options screen. */
const NAMED: Record<string, string> = {
  ArrowUp: "SETA CIMA",
  ArrowDown: "SETA BAIXO",
  ArrowLeft: "SETA ESQ",
  ArrowRight: "SETA DIR",
  Space: "ESPAÇO",
  ShiftLeft: "SHIFT ESQ",
  ShiftRight: "SHIFT DIR",
  ControlLeft: "CTRL ESQ",
  ControlRight: "CTRL DIR",
  AltLeft: "ALT ESQ",
  AltRight: "ALT DIR",
  Enter: "ENTER",
};

export function keyLabel(code: string): string {
  return (NAMED[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "NUM ")).toUpperCase();
}
