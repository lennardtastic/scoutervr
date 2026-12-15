import type { Detection, FromWorker, ToWorker } from './types';

export type DetectorState = 'idle' | 'loading' | 'ready' | 'error';

/** Width frames are downscaled to before inference (the model itself runs at 320×320). */
const FRAME_WIDTH = 640;

export interface FrameResult<M> {
  detections: Detection[];
  meta: M;
  inferenceMs: number;
}

/**
 * Main-thread side of the detection worker. Applies back-pressure: at most one
 * frame in flight, and at most `maxFps` submissions per second.
 */
export class PersonDetector<M> {
  state: DetectorState = 'idle';
  delegate: 'GPU' | 'CPU' | null = null;
  /** Rolling average inference time (ms) — for the debug readout. */
  inferenceMs = 0;
  private worker: Worker | null = null;
  private busy = false;
  private lastSubmit = -Infinity;
  private nextId = 1;
  private readonly pending = new Map<number, M>();

  constructor(
    private readonly onResult: (r: FrameResult<M>) => void,
    private readonly maxFps = 12,
  ) {}

  init(): void {
    if (this.worker) return;
    this.state = 'loading';
    this.worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.handle(e.data);
    this.worker.onerror = (e) => {
      console.error('[detector] worker error', e);
      this.state = 'error';
    };
    this.send({ type: 'init', baseUrl: document.baseURI });
  }

  /** Submits a video frame if the worker is free. `meta` is returned with the result. */
  submit(video: HTMLVideoElement, meta: M, now = performance.now()): void {
    if (this.state !== 'ready' || this.busy) return;
    if (now - this.lastSubmit < 1000 / this.maxFps) return;
    if (video.readyState < 2 || !video.videoWidth) return;

    this.busy = true;
    this.lastSubmit = now;
    const id = this.nextId++;
    this.pending.set(id, meta);
    const resizeHeight = Math.round((FRAME_WIDTH * video.videoHeight) / video.videoWidth);
    createImageBitmap(video, { resizeWidth: FRAME_WIDTH, resizeHeight, resizeQuality: 'low' })
      .then((frame) => this.send({ type: 'detect', id, frame, timestamp: now }, [frame]))
      .catch((err) => {
        console.warn('[detector] frame capture failed', err);
        this.pending.delete(id);
        this.busy = false;
      });
  }

  private handle(msg: FromWorker): void {
    switch (msg.type) {
      case 'ready':
        this.state = 'ready';
        this.delegate = msg.delegate;
        console.info(`[detector] ready (${msg.delegate})`);
        break;
      case 'error':
        console.error('[detector]', msg.message);
        if (this.state === 'loading') this.state = 'error';
        this.busy = false;
        break;
      case 'result': {
        this.busy = false;
        const meta = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        this.inferenceMs = this.inferenceMs
          ? this.inferenceMs * 0.9 + msg.inferenceMs * 0.1
          : msg.inferenceMs;
        if (meta !== undefined)
          this.onResult({ detections: msg.detections, meta, inferenceMs: msg.inferenceMs });
        break;
      }
    }
  }

  private send(msg: ToWorker, transfer: Transferable[] = []): void {
    this.worker?.postMessage(msg, transfer);
  }
}
