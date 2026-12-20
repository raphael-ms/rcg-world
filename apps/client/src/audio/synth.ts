/**
 * A tiny Web Audio synthesizer. Every sound effect and tune in the game is generated here,
 * so there are no audio files and nothing borrowed from other games.
 */
let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

export function audio(): { ctx: AudioContext; sfx: GainNode; music: GainNode } | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
  }
  return { ctx, sfx: sfxBus!, music: musicBus! };
}

/** Browsers start audio suspended until the first user gesture. */
export function unlockAudio(): void {
  const resume = () => void audio()?.ctx.resume();
  window.addEventListener("keydown", resume);
  window.addEventListener("pointerdown", resume);
  window.addEventListener("gamepadconnected", resume);
}

export function setVolumes(music: number, sfx: number): void {
  const a = audio();
  if (!a) return;
  a.music.gain.value = (music / 10) ** 2 * 0.6;
  a.sfx.gain.value = (sfx / 10) ** 2;
}

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x3fffffff) - 1;
    }
  }
  return noiseBuffer;
}

export interface Tone {
  wave: OscillatorType | "noise";
  freq: number;
  /** Frequency at the end of the sound (slide). */
  to?: number;
  dur: number;
  vol?: number;
  attack?: number;
  /** Vibrato depth in Hz. */
  vib?: number;
  delay?: number;
  /** Low-pass cutoff for noise. */
  cutoff?: number;
}

export function play(t: Tone, bus: "sfx" | "music" = "sfx", at?: number): void {
  const a = audio();
  if (!a || a.ctx.state !== "running") return;
  const c = a.ctx;
  const start = (at ?? c.currentTime) + (t.delay ?? 0);
  const end = start + t.dur;
  const gain = c.createGain();
  const vol = t.vol ?? 0.3;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(vol, start + (t.attack ?? 0.005));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(bus === "sfx" ? a.sfx : a.music);
  if (t.wave === "noise") {
    const src = c.createBufferSource();
    src.buffer = noise(c);
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(t.cutoff ?? t.freq, start);
    if (t.to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, t.to), end);
    src.connect(filter).connect(gain);
    src.start(start);
    src.stop(end + 0.02);
    return;
  }
  const osc = c.createOscillator();
  osc.type = t.wave;
  osc.frequency.setValueAtTime(t.freq, start);
  if (t.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, t.to), end);
  if (t.vib) {
    const lfo = c.createOscillator();
    const depth = c.createGain();
    lfo.frequency.value = 6;
    depth.gain.value = t.vib;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(start);
    lfo.stop(end);
  }
  osc.connect(gain);
  osc.start(start);
  osc.stop(end + 0.02);
}
