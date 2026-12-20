import { KeyState } from "../input/keys.ts";

export type MenuAction = "up" | "down" | "left" | "right" | "confirm" | "back";

const KEYS: Record<MenuAction, string[]> = {
  up: ["ArrowUp", "KeyW"],
  down: ["ArrowDown", "KeyS"],
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  confirm: ["Enter", "Space", "NumpadEnter"],
  back: ["Escape", "Backspace"],
};

let shared: KeyState | null = null;
export function sharedKeys(): KeyState {
  return (shared ??= new KeyState());
}

/** Edge-triggered menu input from the keyboard and every connected gamepad. */
export class MenuInput {
  private prev = new Set<string>();
  private keys = sharedKeys();

  /** Call once per frame; returns the actions pressed since the last call. */
  poll(): Set<MenuAction> {
    const now = new Set<string>();
    for (const [action, codes] of Object.entries(KEYS)) if (this.keys.any(codes)) now.add(action);
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const b = (i: number) => !!pad.buttons[i]?.pressed;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (b(12) || ay < -0.5) now.add("up");
      if (b(13) || ay > 0.5) now.add("down");
      if (b(14) || ax < -0.5) now.add("left");
      if (b(15) || ax > 0.5) now.add("right");
      if (b(0) || b(9)) now.add("confirm");
      if (b(1)) now.add("back");
    }
    const pressed = new Set<MenuAction>();
    for (const a of now) if (!this.prev.has(a)) pressed.add(a as MenuAction);
    this.prev = now;
    return pressed;
  }

  /** Swallow keys already held when a scene opens, so one press does not act twice. */
  prime(): void {
    this.poll();
  }
}
