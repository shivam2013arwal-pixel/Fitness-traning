/**
 * Tiny synthesised sound set (WebAudio). No audio files to download and no
 * allocations during play beyond the short-lived oscillator nodes.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private enabled = true;

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.5 : 0;
      master.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.noiseBuf = buf;
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master && this.ctx) this.master.gain.setValueAtTime(on ? 0.5 : 0, this.ctx.currentTime);
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, freq: number, q: number, vol: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuf || !this.enabled) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  whoosh(): void {
    this.noise(0.12, 900, 0.8, 0.22);
  }

  punch(): void {
    this.noise(0.07, 1800, 0.7, 0.5);
    this.tone('sine', 190, 70, 0.1, 0.6);
  }

  kick(): void {
    this.noise(0.1, 1100, 0.7, 0.6);
    this.tone('sine', 150, 45, 0.17, 0.8);
  }

  block(): void {
    this.tone('square', 320, 170, 0.06, 0.22);
    this.noise(0.05, 2600, 1, 0.3);
  }

  jump(): void {
    this.tone('sine', 300, 620, 0.12, 0.16);
  }

  land(): void {
    this.noise(0.08, 300, 0.8, 0.32);
  }

  bell(): void {
    this.tone('sine', 880, 880, 0.9, 0.32);
    this.tone('sine', 1320, 1320, 0.6, 0.16);
    this.tone('triangle', 1760, 1760, 0.4, 0.08);
  }

  ko(): void {
    this.tone('sine', 130, 30, 0.8, 0.9);
    this.noise(0.45, 380, 0.5, 0.5);
  }

  click(): void {
    this.tone('triangle', 660, 440, 0.05, 0.18);
  }

  round(): void {
    this.tone('triangle', 440, 440, 0.22, 0.22);
  }

  win(): void {
    this.tone('triangle', 523, 523, 0.18, 0.28, 0);
    this.tone('triangle', 659, 659, 0.18, 0.28, 0.16);
    this.tone('triangle', 784, 784, 0.18, 0.28, 0.32);
    this.tone('triangle', 1047, 1047, 0.5, 0.32, 0.48);
  }

  lose(): void {
    this.tone('triangle', 392, 392, 0.24, 0.26, 0);
    this.tone('triangle', 330, 330, 0.24, 0.26, 0.22);
    this.tone('triangle', 262, 262, 0.6, 0.28, 0.44);
  }
}

export const sfx = new Sfx();
