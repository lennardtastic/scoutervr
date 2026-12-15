import type { CameraFeed } from '../camera/feed';
import type { Rect } from '../hud/ui';
import { PersonDetector, type FrameResult } from './detector';
import { PowerReading, RAMP_MS } from './powerLevel';
import { headShift, projectBoxDesktop, projectBoxXR, type Calibration } from './projection';
import { Tracker } from './tracker';

/** Manual mode: after pressing Scan, people found within this window get scanned. */
export const ACQUIRE_MS = 2000;
/** Manual mode: how long locked readings stay up before the scouter goes back to standby. */
export const HOLD_MS = 5000;

export interface Target {
  id: number;
  /** Bounding rect in HUD canvas pixels. */
  rect: Rect;
  reading: PowerReading;
}

export type ScoutStatus =
  'no-camera' | 'camera-pending' | 'loading' | 'error' | 'auto' | 'standby' | 'scanning';

export interface ScoutEnv {
  isXR(): boolean;
  /** Current head orientation quaternion [x, y, z, w]. */
  headQuat(): number[];
  calibration(): Calibration;
}

export interface ScoutHooks {
  onRampStart?(target: Target): void;
  onLock?(target: Target): void;
}

interface FrameMeta {
  quat: number[];
  videoW: number;
  videoH: number;
  mirrored: boolean;
  xr: boolean;
}

/**
 * Auto-scout orchestration: camera → detector worker → tracker → power readings
 * → HUD-space targets.
 *  - Auto mode: detection runs continuously; each newly confirmed person is scanned.
 *  - Manual mode: idle until scan(); then people found within ACQUIRE_MS are scanned
 *    and shown until HOLD_MS after their reading locks.
 */
export class Scout {
  autoMode = true;
  targets: Target[] = [];
  private readonly tracker = new Tracker();
  private readonly readings = new Map<number, PowerReading>();
  private readonly detector: PersonDetector<FrameMeta>;
  private lastMeta: FrameMeta | null = null;
  private activeUntil = -Infinity;
  private acquireUntil = -Infinity;
  private now = 0;

  constructor(
    private readonly feed: CameraFeed,
    private readonly env: ScoutEnv,
    private readonly hooks: ScoutHooks = {},
  ) {
    this.detector = new PersonDetector((r) => this.onFrame(r));
  }

  /** Starts loading the detection model. */
  start(): void {
    this.detector.init();
  }

  get status(): ScoutStatus {
    const cam = this.feed.state;
    if (cam === 'denied' || cam === 'unavailable' || cam === 'error') return 'no-camera';
    if (cam !== 'live') return 'camera-pending';
    if (this.detector.state === 'error') return 'error';
    if (this.detector.state !== 'ready') return 'loading';
    if (this.autoMode) return 'auto';
    return this.active ? 'scanning' : 'standby';
  }

  /** e.g. "GPU 18MS" once inference has run. */
  get perfLabel(): string {
    const { delegate, inferenceMs } = this.detector;
    return delegate && inferenceMs ? `${delegate} ${Math.round(inferenceMs)}MS` : '';
  }

  setAutoMode(on: boolean): void {
    this.autoMode = on;
    if (on) this.activeUntil = -Infinity;
  }

  /** Scan button: rescan everyone in auto mode; open an acquisition window in manual mode. */
  scan(now: number): void {
    if (this.autoMode) {
      for (const t of this.targets) {
        t.reading.start(now);
        this.hooks.onRampStart?.(t);
      }
      return;
    }
    this.acquireUntil = now + ACQUIRE_MS;
    this.activeUntil = Math.max(this.activeUntil, now + ACQUIRE_MS + RAMP_MS + HOLD_MS);
    for (const r of this.readings.values()) r.start(now);
  }

  private get active(): boolean {
    return this.autoMode || this.now < this.activeUntil;
  }

  update(now: number): void {
    this.now = now;
    if (!this.active) {
      if (this.targets.length || this.tracker.tracks.length) this.reset();
      return;
    }

    if (this.feed.ready) {
      const v = this.feed.video;
      this.detector.submit(
        v,
        {
          quat: this.env.headQuat(),
          videoW: v.videoWidth,
          videoH: v.videoHeight,
          mirrored: this.feed.mirrored,
          xr: this.env.isXR(),
        },
        now,
      );
    }
    this.tracker.prune(now);

    const canAcquire = this.autoMode || now < this.acquireUntil;
    const targets: Target[] = [];
    const live = new Set<number>();
    for (const track of this.tracker.tracks) {
      live.add(track.id);
      if (!this.tracker.isConfirmed(track)) continue;
      let reading = this.readings.get(track.id);
      if (!reading) {
        reading = new PowerReading();
        this.readings.set(track.id, reading);
      }
      const target: Target = { id: track.id, rect: this.project(track.box), reading };
      if (!reading.started && canAcquire) {
        reading.start(now);
        this.hooks.onRampStart?.(target);
      }
      if (reading.consumeLock(now)) {
        this.hooks.onLock?.(target);
        if (!this.autoMode) this.activeUntil = Math.max(this.activeUntil, now + HOLD_MS);
      }
      // Manual mode only shows people that are being / have been scanned.
      if (this.autoMode || reading.started) targets.push(target);
    }
    for (const id of this.readings.keys()) if (!live.has(id)) this.readings.delete(id);
    this.targets = targets;
  }

  private onFrame({ detections, meta }: FrameResult<FrameMeta>): void {
    if (!this.active) return;
    this.lastMeta = meta;
    this.tracker.update(detections, performance.now());
  }

  private project(box: { x: number; y: number; w: number; h: number }): Rect {
    const meta = this.lastMeta;
    if (!meta) return { x: 0, y: 0, w: 0, h: 0 };
    if (meta.xr && this.env.isXR()) {
      const shift = headShift(meta.quat, this.env.headQuat());
      return projectBoxXR(box, meta.videoW / meta.videoH, this.env.calibration(), shift);
    }
    return projectBoxDesktop(box, meta.videoW, meta.videoH, meta.mirrored);
  }

  private reset(): void {
    this.tracker.clear();
    this.readings.clear();
    this.targets = [];
    this.lastMeta = null;
  }
}
