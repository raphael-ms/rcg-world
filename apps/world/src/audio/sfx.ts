/**
 * Tiny synthesized sounds: no files, just oscillators. The audio context
 * starts on the first click or key press (browsers need a gesture), and the
 * mute choice is kept per browser.
 */
const MUTE_KEY = "visconde-world-muted";

type Note = { f: number; at: number; dur: number; type?: OscillatorType; vol?: number; slide?: number };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem(MUTE_KEY) === "1";

function wake(): void {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, wake, { passive: true });

function play(notes: Note[]): void {
  if (muted || !ctx || !master || ctx.state !== "running") return;
  const t0 = ctx.currentTime + 0.01;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = n.type ?? "square";
    osc.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.slide, t0 + n.at + n.dur);
    const v = n.vol ?? 0.5;
    g.gain.setValueAtTime(0, t0 + n.at);
    g.gain.linearRampToValueAtTime(v, t0 + n.at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + n.at + n.dur);
    osc.connect(g).connect(master);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.02);
  }
}

export const sfx = {
  /** Someone else said something in my area. */
  chat: () => play([{ f: 880, at: 0, dur: 0.05, vol: 0.3 }, { f: 1175, at: 0.06, dur: 0.07, vol: 0.3 }]),
  /** My own line went out. */
  sent: () => play([{ f: 660, at: 0, dur: 0.05, vol: 0.2 }]),
  /** An emote popped. */
  emote: () => play([{ f: 520, at: 0, dur: 0.12, type: "triangle", slide: 1040, vol: 0.5 }]),
  /** Through a door. */
  door: () => play([
    { f: 392, at: 0, dur: 0.09, vol: 0.3 },
    { f: 523, at: 0.08, dur: 0.09, vol: 0.3 },
    { f: 784, at: 0.16, dur: 0.16, vol: 0.3 },
  ]),
  /** Someone arrived in my area. */
  hello: () => play([{ f: 988, at: 0, dur: 0.1, type: "triangle", vol: 0.4 }, { f: 1319, at: 0.1, dur: 0.2, type: "triangle", vol: 0.4 }]),
  /** Table tennis: ball on racket, ball on table, a point and a won match. `vol` fades with distance. */
  racket: (vol: number, smash: boolean) => play([{ f: smash ? 1500 : 1150, at: 0, dur: smash ? 0.09 : 0.05, type: "triangle", slide: smash ? 500 : 800, vol: vol * (smash ? 1 : 0.8) }]),
  bounce: (vol: number) => play([{ f: 720, at: 0, dur: 0.035, type: "triangle", slide: 520, vol: vol * 0.6 }]),
  point: (mine: boolean) => play(mine ? [{ f: 784, at: 0, dur: 0.08, vol: 0.3 }, { f: 1047, at: 0.08, dur: 0.14, vol: 0.3 }] : [{ f: 330, at: 0, dur: 0.18, vol: 0.3, slide: 220 }]),
  match: (mine: boolean) => play((mine ? [523, 659, 784, 1047] : [392, 349, 311, 262]).map((f, i) => ({ f, at: i * 0.12, dur: 0.16, vol: 0.3 }))),
  /** Opening a game or the mirror. */
  open: () => play([{ f: 330, at: 0, dur: 0.08, vol: 0.3 }, { f: 660, at: 0.07, dur: 0.14, vol: 0.3 }]),
  /** Gulp gulp: Tia Lila's juice. */
  gulp: () => play([
    { f: 300, at: 0, dur: 0.07, type: "sine", slide: 180, vol: 0.6 },
    { f: 300, at: 0.12, dur: 0.07, type: "sine", slide: 180, vol: 0.6 },
    { f: 660, at: 0.26, dur: 0.18, type: "triangle", slide: 1320, vol: 0.4 },
  ]),
  /** The Búfalo Animal roars. */
  roar: () => play([
    { f: 110, at: 0, dur: 0.5, type: "sawtooth", slide: 70, vol: 0.6 },
    { f: 165, at: 0.05, dur: 0.45, type: "square", slide: 90, vol: 0.3 },
  ]),
  /** A kick on the ball. */
  kick: () => play([{ f: 180, at: 0, dur: 0.06, type: "square", slide: 90, vol: 0.5 }]),
  /** GOOOL! */
  goal: () => play([
    { f: 523, at: 0, dur: 0.12, vol: 0.4 },
    { f: 659, at: 0.12, dur: 0.12, vol: 0.4 },
    { f: 784, at: 0.24, dur: 0.12, vol: 0.4 },
    { f: 1047, at: 0.36, dur: 0.4, vol: 0.4 },
  ]),
  /** A high five or a hug. */
  meet: () => play([{ f: 1200, at: 0, dur: 0.05, type: "square", vol: 0.4 }, { f: 1600, at: 0.05, dur: 0.12, type: "triangle", vol: 0.4 }]),
  get muted() {
    return muted;
  },
  /** Flip mute; returns the new state. */
  toggle(): boolean {
    muted = !muted;
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    if (!muted) {
      wake();
      setTimeout(() => sfx.open(), 30);
    }
    return muted;
  },
};
