import type { CameraFeed } from '../camera/feed';
import type { Rect } from '../hud/ui';
import { PersonDetector, type FrameResult } from './detector';
import { PowerReading, RAMP_MS } from './powerLevel';
import { choosePrimary } from './primary';
import { headShift, projectBoxDesktop, projectBoxXR, type Calibration } from './projection';
import { Tracker } from './tracker';
import type { Box } from './types';

/** Manual mode: after pressing Scan, people found within this window get scanned. */
export const ACQUIRE_MS = 2000;
/** Manual mode: how long locked readings stay up before the scouter goes back to standby. */
export const HOLD_MS = 5000;
/** After the target is lost, someone reappearing nearby within this time is the same person. */
export const CONTINUITY_MS = 2000;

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

/** The one person currently being scouted. */
interface Primary {
  id: number;
  reading: PowerReading;
  lastBox: Box;
  lastSeen: number;
}

interface FrameMeta {
  quat: number[];
  videoW: number;
  videoH: number;
  mirrored: boolean;
  xr: boolean;
}

/**
 * Auto-scout orchestration: camera → detector worker → tracker → one primary
 * target → power reading → HUD-space target. Only one person is scouted at a time
 * (the most central/biggest, sticky while tracked) so the scouter doesn't hunt.
 *  - Auto mode: detection runs continuously; each new primary target is scanned.
 *  - Manual mode: idle until scan(); then the primary found within ACQUIRE_MS is
 *    scanned and shown until HOLD_MS after its reading locks.
 */
export class Scout {
  autoMode = true;
  targets: Target[] = [];
  private readonly tracker = new Tracker();
  private primary: Primary | null = null;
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

  /** Scan button: rescan the target in auto mode; open an acquisition window in manual mode. */
  scan(now: number): void {
    if (this.autoMode) {
      const target = this.targets[0];
      if (target) {
        target.reading.start(now);
        this.hooks.onRampStart?.(target);
      }
      return;
    }
    this.acquireUntil = now + ACQUIRE_MS;
    this.activeUntil = Math.max(this.activeUntil, now + ACQUIRE_MS + RAMP_MS + HOLD_MS);
    // Rescan a target that is still up; otherwise the next one found starts fresh.
    if (this.primary) this.primary.reading = new PowerReading();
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
    const confirmed = this.tracker.tracks.filter((t) => this.tracker.isConfirmed(t));
    const p = this.primary;
    const recent = p && now - p.lastSeen <= CONTINUITY_MS ? p : null;
    const choice = choosePrimary(confirmed, recent?.id ?? null, recent?.lastBox ?? null);

    if (!choice) {
      if (p && !recent) this.primary = null;
      this.targets = [];
      return;
    }
    const track = confirmed.find((t) => t.id === choice.id)!;
    if (recent && choice.continued) {
      recent.id = track.id;
    } else {
      // A different person. Don't jump to them while the old target may still come
      // back (anti-hunting), and only if we're allowed to acquire.
      if (recent || !canAcquire) {
        this.targets = [];
        return;
      }
      this.primary = {
        id: track.id,
        reading: new PowerReading(),
        lastBox: track.box,
        lastSeen: now,
      };
    }
    const primary = this.primary!;
    primary.lastBox = { ...track.box };
    primary.lastSeen = now;

    const target: Target = {
      id: primary.id,
      rect: this.project(track.box),
      reading: primary.reading,
    };
    if (!primary.reading.started && canAcquire) {
      primary.reading.start(now);
      this.hooks.onRampStart?.(target);
    }
    if (primary.reading.consumeLock(now)) {
      this.hooks.onLock?.(target);
      if (!this.autoMode) this.activeUntil = Math.max(this.activeUntil, now + HOLD_MS);
    }
    // Manual mode only shows a target that is being / has been scanned.
    this.targets = this.autoMode || primary.reading.started ? [target] : [];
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
    this.primary = null;
    this.targets = [];
    this.lastMeta = null;
  }
}
