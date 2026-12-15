export const FINAL_POWER_LEVEL = 9000;
export const RAMP_MS = 2600;

export type ScanPhase = 'idle' | 'ramping' | 'locked';

/**
 * One target's power reading: idle → ramping (number climbs with jitter)
 * → locked at 9000. Time is passed in (ms) so it's deterministic to test.
 */
export class PowerReading {
  private startedAt: number | null = null;
  private lockReported = false;

  constructor(private readonly random: () => number = Math.random) {}

  start(now: number): void {
    this.startedAt = now;
    this.lockReported = false;
  }

  get started(): boolean {
    return this.startedAt !== null;
  }

  phaseAt(now: number): ScanPhase {
    if (this.startedAt === null) return 'idle';
    return now - this.startedAt >= RAMP_MS ? 'locked' : 'ramping';
  }

  /** Ramp progress in [0, 1]. */
  progressAt(now: number): number {
    if (this.startedAt === null) return 0;
    return Math.min(1, Math.max(0, (now - this.startedAt) / RAMP_MS));
  }

  valueAt(now: number): number {
    const phase = this.phaseAt(now);
    if (phase === 'idle') return 0;
    if (phase === 'locked') return FINAL_POWER_LEVEL;
    const p = this.progressAt(now);
    // Accelerating climb with jitter that fades as the reading converges.
    const base = FINAL_POWER_LEVEL * Math.pow(p, 2.2);
    const jitter = (this.random() - 0.5) * 0.12 * FINAL_POWER_LEVEL * (1 - p);
    return Math.round(Math.min(FINAL_POWER_LEVEL - 1, Math.max(0, base + jitter)));
  }

  /** True exactly once, on the first call after the reading has locked. */
  consumeLock(now: number): boolean {
    if (this.lockReported || this.phaseAt(now) !== 'locked') return false;
    this.lockReported = true;
    return true;
  }
}
