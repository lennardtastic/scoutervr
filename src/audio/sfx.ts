export type SfxName = 'click' | 'ramp' | 'lock';

const NAMES: SfxName[] = ['click', 'ramp', 'lock'];
/** Optional user-supplied overrides in public/sfx/ (gitignored), tried in this order. */
const OVERRIDE_EXTENSIONS = ['mp3', 'wav'];

/**
 * Start times (s) of the ramp's beeps: they speed up as the reading climbs,
 * like the scouter counting. Exported for testing.
 */
export function rampTickTimes(duration: number): number[] {
  const times: number[] = [];
  let t = 0;
  while (t < duration - 0.05) {
    times.push(t);
    const p = t / duration;
    t += 0.14 - 0.105 * Math.pow(p, 1.2); // 140 ms → 35 ms
  }
  return times;
}

interface Voice {
  stop(): void;
}

/**
 * Scouter sound effects, synthesized with the Web Audio API (no audio assets).
 * Browsers only allow audio after a user gesture: call unlock() from input handlers.
 */
export class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly overrides = new Map<SfxName, AudioBuffer>();
  private rampVoice: Voice | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly rampSeconds: number,
  ) {}

  /** Creates/resumes the AudioContext. Safe to call on every user gesture. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
      void this.loadOverrides();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(name: SfxName): void {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || !this.master || ctx.state !== 'running') return;
    if (name === 'ramp' || name === 'lock') this.stopRamp();

    const buffer = this.overrides.get(name);
    const voice = buffer ? this.playBuffer(buffer) : this.synth(name, ctx.currentTime + 0.01);
    if (name === 'ramp') this.rampVoice = voice;
  }

  stopRamp(): void {
    this.rampVoice?.stop();
    this.rampVoice = null;
  }

  private synth(name: SfxName, t0: number): Voice {
    switch (name) {
      case 'click':
        return this.voices([this.beep(2200, t0, 0.035, 0.12)]);
      case 'lock':
        return this.voices([
          this.beep(2800, t0, 0.08, 0.16),
          this.beep(2800, t0 + 0.12, 0.08, 0.16),
          this.beep(3600, t0 + 0.24, 0.38, 0.2),
        ]);
      case 'ramp':
        return this.ramp(t0);
    }
  }

  /** Rising filtered whine plus accelerating, rising beeps. */
  private ramp(t0: number): Voice {
    const ctx = this.ctx!;
    const dur = this.rampSeconds;
    const end = t0 + dur;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, t0);
    osc.frequency.exponentialRampToValueAtTime(2600, end);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 8;
    filter.frequency.setValueAtTime(600, t0);
    filter.frequency.exponentialRampToValueAtTime(5200, end);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.06, t0 + 0.15);
    gain.gain.linearRampToValueAtTime(0.1, end - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(filter).connect(gain).connect(this.master!);
    osc.start(t0);
    osc.stop(end + 0.05);

    const ticks = rampTickTimes(dur).map((t) =>
      this.beep(1400 + 1800 * (t / dur), t0 + t, 0.025, 0.09),
    );
    return this.voices([osc, ...ticks]);
  }

  /** A short square-wave beep with a click-free envelope. */
  private beep(freq: number, at: number, dur: number, volume: number): OscillatorNode {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.004);
    gain.gain.setValueAtTime(volume, at + dur - 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    return osc;
  }

  private voices(nodes: AudioScheduledSourceNode[]): Voice {
    return {
      stop: () => {
        const now = this.ctx?.currentTime ?? 0;
        for (const n of nodes) {
          try {
            n.stop(now);
          } catch {
            /* already stopped */
          }
        }
      },
    };
  }

  private playBuffer(buffer: AudioBuffer): Voice {
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    src.connect(this.master!);
    src.start();
    return this.voices([src]);
  }

  private async loadOverrides(): Promise<void> {
    for (const name of NAMES) {
      for (const ext of OVERRIDE_EXTENSIONS) {
        try {
          const res = await fetch(new URL(`sfx/${name}.${ext}`, this.baseUrl));
          if (!res.ok) continue;
          this.overrides.set(name, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
          console.info(`[sfx] using override sfx/${name}.${ext}`);
          break;
        } catch {
          /* missing or undecodable (e.g. an HTML fallback page): keep the synth */
        }
      }
    }
  }
}
