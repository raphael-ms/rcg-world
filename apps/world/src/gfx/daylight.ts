/**
 * The plaza follows the clock in São Paulo: clear by day, warm at dawn and
 * dusk, deep blue at night with the lamps lit. `?hour=21` previews a time.
 */
export interface Sky {
  /** Tint laid over the plaza. */
  color: number;
  /** How strong the tint is, 0 to 1. */
  alpha: number;
  /** How bright the lamp glows are, 0 to 1. */
  lamps: number;
}

const NIGHT = 0x0b1240;
const WARM = 0xff8a4a;
const CLEAR = 0xffffff;

/** Keyframes over the day, by hour; the sky is blended between them. */
const KEYS: [number, Sky][] = [
  [0, { color: NIGHT, alpha: 0.5, lamps: 1 }],
  [4.5, { color: NIGHT, alpha: 0.5, lamps: 1 }],
  [6, { color: WARM, alpha: 0.18, lamps: 0.4 }],
  [7.5, { color: CLEAR, alpha: 0, lamps: 0 }],
  [16.5, { color: CLEAR, alpha: 0, lamps: 0 }],
  [18, { color: WARM, alpha: 0.22, lamps: 0.5 }],
  [19.5, { color: NIGHT, alpha: 0.5, lamps: 1 }],
  [24, { color: NIGHT, alpha: 0.5, lamps: 1 }],
];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function mix(a: number, b: number, k: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  return [16, 8, 0].reduce((acc, s) => acc | (Math.round(lerp(ch(a, s), ch(b, s), k)) << s), 0);
}

export function skyAt(hour: number): Sky {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < KEYS.length; i++) {
    const [h1, b] = KEYS[i]!;
    if (h > h1) continue;
    const [h0, a] = KEYS[i - 1]!;
    const k = h1 === h0 ? 1 : (h - h0) / (h1 - h0);
    // fade the tint's color only while it is visible, so clear never shows white
    const color = a.alpha === 0 ? b.color : b.alpha === 0 ? a.color : mix(a.color, b.color, k);
    return { color, alpha: lerp(a.alpha, b.alpha, k), lamps: lerp(a.lamps, b.lamps, k) };
  }
  return KEYS[0]![1];
}

/** The hour in São Paulo now, with minutes as a fraction (or the `?hour=` preview). */
export function saoPauloHour(now = new Date(), search = typeof location === "undefined" ? "" : location.search): number {
  const q = new URLSearchParams(search);
  const preview = Number(q.get("hour"));
  if (q.has("hour") && Number.isFinite(preview)) return preview;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}
