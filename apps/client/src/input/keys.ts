import type { Command } from "@vb/sim";
import { options } from "../settings/options.ts";

/** Tracks held keys by KeyboardEvent.code, so left and right Shift can be told apart. */
export class KeyState {
  private held = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => {
      if (GAME_KEYS.has(e.code) || Object.values(soloKeys()).some((codes: string[]) => codes.includes(e.code))) e.preventDefault();
      this.held.add(e.code);
    });
    target.addEventListener("keyup", (e) => this.held.delete(e.code));
    target.addEventListener("blur", () => this.held.clear());
  }

  down(code: string): boolean {
    return this.held.has(code);
  }

  any(codes: readonly string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }
}

export interface KeyLayout {
  up: readonly string[];
  down: readonly string[];
  left: readonly string[];
  right: readonly string[];
  bomb: readonly string[];
  action: readonly string[];
}

/** Online players and solo play: WASD or arrows, Space, Shift. */
export const SOLO_KEYS: KeyLayout = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  bomb: ["Space"],
  action: ["ShiftLeft", "ShiftRight"],
};

/** Local P1 when sharing a keyboard. */
export const P1_KEYS: KeyLayout = {
  up: ["KeyW"],
  down: ["KeyS"],
  left: ["KeyA"],
  right: ["KeyD"],
  bomb: ["Space"],
  action: ["ShiftLeft"],
};

/** Local P2 when sharing a keyboard. */
export const P2_KEYS: KeyLayout = {
  up: ["ArrowUp"],
  down: ["ArrowDown"],
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  bomb: ["Enter", "NumpadEnter"],
  action: ["ShiftRight"],
};

/** The solo/online layout, as rebound in the options screen. */
export function soloKeys(): KeyLayout {
  return options().keys;
}

const GAME_KEYS = new Set(
  [SOLO_KEYS, P2_KEYS].flatMap((l) => [...l.up, ...l.down, ...l.left, ...l.right, ...l.bomb, ...l.action]),
);

export function keyboardCommand(keys: KeyState, layout: KeyLayout): Command {
  const sign = (neg: boolean, pos: boolean) => ((pos ? 1 : 0) - (neg ? 1 : 0)) as -1 | 0 | 1;
  return {
    dx: sign(keys.any(layout.left), keys.any(layout.right)),
    dy: sign(keys.any(layout.up), keys.any(layout.down)),
    bomb: keys.any(layout.bomb),
    action: keys.any(layout.action),
  };
}

/** Gamepad: D-pad or left stick to move, A for bomb, B for action. */
export function gamepadCommand(index: number): Command | null {
  const pad = navigator.getGamepads?.()[index];
  if (!pad) return null;
  const b = (i: number) => !!pad.buttons[i]?.pressed;
  const ax = pad.axes[0] ?? 0;
  const ay = pad.axes[1] ?? 0;
  const dead = 0.4;
  const dx = (b(15) || ax > dead ? 1 : 0) - (b(14) || ax < -dead ? 1 : 0);
  const dy = (b(13) || ay > dead ? 1 : 0) - (b(12) || ay < -dead ? 1 : 0);
  return { dx: dx as -1 | 0 | 1, dy: dy as -1 | 0 | 1, bomb: b(0), action: b(1) };
}

/** Combine two commands: either source can press. */
export function mergeCommands(a: Command, b: Command | null): Command {
  if (!b) return a;
  return {
    dx: (a.dx || b.dx) as -1 | 0 | 1,
    dy: (a.dy || b.dy) as -1 | 0 | 1,
    bomb: a.bomb || b.bomb,
    action: a.action || b.action,
  };
}
