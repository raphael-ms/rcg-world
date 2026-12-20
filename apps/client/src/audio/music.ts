import { audio, play } from "./synth.ts";

/**
 * A small step sequencer for chiptune loops. Each track is original: a scale, a bass line,
 * a lead line and a drum pattern, all written as scale degrees on 16th-note steps.
 * "." is a rest, digits are scale degrees (0-9), letters a-f continue the scale upward.
 */
interface Track {
  bpm: number;
  root: number; // MIDI note of degree 0
  scale: number[]; // semitone offsets
  bass: string;
  lead: string;
  drums: string; // k = kick, s = snare, h = hat
  leadWave: OscillatorType;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];

export const TRACKS: Record<string, Track> = {
  title: {
    bpm: 120, root: 57, scale: MAJOR, leadWave: "square",
    bass: "0...0...3...4...5...5...3...4...",
    lead: "7.9.a.9.7...4.5.7.5.4.2.4.......",
    drums: "k.h.s.h.k.h.s.hhk.h.s.h.k.k.s.h.",
  },
  castelo: {
    bpm: 132, root: 55, scale: MAJOR, leadWave: "square",
    bass: "0.0.4.4.5.5.3.4.0.0.4.4.5.3.4...",
    lead: "4.5.7...7.9.7.5.4.2.4...2.1.0...",
    drums: "k.h.s.h.k.h.s.h.k.h.s.h.k.kss.h.",
  },
  quadra: {
    bpm: 144, root: 52, scale: MIXO, leadWave: "square",
    bass: "0..00..04..44..43..33..34..4.4.4",
    lead: "7.7.9.7.6.4...4.6.7.9.a.9.7.....",
    drums: "k.hhs.hhk.hhs.hhk.hhs.hhk.ksskss",
  },
  visconde: {
    bpm: 124, root: 50, scale: DORIAN, leadWave: "triangle",
    bass: "0...0.2.3...3.4.5...5.4.3...2...",
    lead: "a.9.7.9.a...c.a.9.7.6.7.9.......",
    drums: "k...s...k.k.s...k...s...k.k.s.ss",
  },
  rodo: {
    bpm: 112, root: 53, scale: MAJOR, leadWave: "triangle",
    bass: "0.4.7.4.3.7.a.7.5.9.c.9.4.7.b.7.",
    lead: "7...6.7.9...7...a...9.7.6...4...",
    drums: "k.h.h.s.h.k.h.s.k.h.h.s.h.k.s.h.",
  },
  "carol-e-ju": {
    bpm: 138, root: 57, scale: MIXO, leadWave: "square",
    bass: "0.0.0.4.3.3.3.4.5.5.5.4.3.2.1...",
    lead: "4.4.5.7...7.9.a.9.7...5.4.5.4...",
    drums: "k.hhs.h.k.hhs.h.k.hhs.h.kkhhs.ss",
  },
  extra: {
    bpm: 150, root: 52, scale: MINOR, leadWave: "sawtooth",
    bass: "0.00.00.3.33.33.5.55.55.4.44.4.4",
    lead: "7...7.6.7.9.a...9.7.6.4.6.7.....",
    drums: "k.h.s.hkk.h.s.h.k.h.s.hkk.hss.ss",
  },
};

const STEPS_AHEAD = 0.25;

function freq(t: Track, ch: string, octave: number): number | null {
  if (ch === ".") return null;
  const idx = parseInt(ch, 16);
  if (Number.isNaN(idx)) return null;
  const n = t.scale.length;
  const midi = t.root + octave * 12 + Math.floor(idx / n) * 12 + t.scale[idx % n]!;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Plays one looping track at a time. */
export class MusicPlayer {
  private track: Track | null = null;
  private key = "";
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;

  playTrack(key: string): void {
    if (key === this.key && this.timer !== null) return;
    this.stop();
    const t = TRACKS[key] ?? TRACKS.castelo!;
    const a = audio();
    if (!a) return;
    this.key = key;
    this.track = t;
    this.step = 0;
    this.nextTime = a.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.key = "";
  }

  private schedule(): void {
    const a = audio();
    const t = this.track;
    if (!a || !t) return;
    if (a.ctx.state !== "running") {
      this.nextTime = a.ctx.currentTime + 0.1;
      return;
    }
    const stepDur = 60 / t.bpm / 4;
    while (this.nextTime < a.ctx.currentTime + STEPS_AHEAD) {
      const i = this.step;
      const at = this.nextTime;
      const bass = freq(t, t.bass[i % t.bass.length]!, -1);
      if (bass) play({ wave: "triangle", freq: bass, dur: stepDur * 1.8, vol: 0.35 }, "music", at);
      const lead = freq(t, t.lead[i % t.lead.length]!, 0);
      if (lead) play({ wave: t.leadWave, freq: lead, dur: stepDur * 1.6, vol: t.leadWave === "square" ? 0.09 : 0.16, vib: 3 }, "music", at);
      const d = t.drums[i % t.drums.length];
      if (d === "k") play({ wave: "sine", freq: 150, to: 45, dur: 0.12, vol: 0.5 }, "music", at);
      else if (d === "s") play({ wave: "noise", freq: 3000, to: 1200, dur: 0.1, vol: 0.2 }, "music", at);
      else if (d === "h") play({ wave: "noise", freq: 9000, dur: 0.03, vol: 0.06, cutoff: 9000 }, "music", at);
      this.step = (this.step + 1) % 64;
      this.nextTime += stepDur;
    }
  }
}
