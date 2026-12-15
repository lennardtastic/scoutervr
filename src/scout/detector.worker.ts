/// <reference lib="webworker" />
/**
 * MediaPipe person detector, run off the main thread so inference never stalls
 * the XR render loop. Must be a *module* worker: MediaPipe then falls back from
 * importScripts to import() of the ES-module WASM loader.
 */
import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';
import type { Detection, FromWorker, ToWorker } from './types';

declare const self: DedicatedWorkerGlobalScope;

/**
 * Minimum detector confidence returned to the main thread. Kept low on purpose:
 * the tracker requires 0.4 to start a track but lets weaker detections keep an
 * existing one alive (hysteresis). EfficientDet-Lite0 is conservative with people.
 */
const SCORE_THRESHOLD = 0.25;
/** Ignore people shorter than this fraction of the frame (distant crowds). */
const MIN_BOX_HEIGHT = 0.12;

let detector: ObjectDetector | null = null;
let lastTimestamp = 0;

const post = (msg: FromWorker) => self.postMessage(msg);

async function create(baseUrl: string, delegate: 'GPU' | 'CPU'): Promise<ObjectDetector> {
  const fileset = await FilesetResolver.forVisionTasks(
    new URL('mediapipe/wasm', baseUrl).href,
    true, // ES-module WASM loader variant
  );
  return ObjectDetector.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: new URL('models/efficientdet_lite0.tflite', baseUrl).href,
      delegate,
    },
    canvas: delegate === 'GPU' ? new OffscreenCanvas(1, 1) : undefined,
    runningMode: 'VIDEO',
    scoreThreshold: SCORE_THRESHOLD,
    maxResults: 8,
    categoryAllowlist: ['person'],
  });
}

async function init(baseUrl: string): Promise<void> {
  try {
    detector = await create(baseUrl, 'GPU');
    post({ type: 'ready', delegate: 'GPU' });
  } catch (gpuErr) {
    console.warn('[detector] GPU delegate failed, falling back to CPU', gpuErr);
    try {
      detector = await create(baseUrl, 'CPU');
      post({ type: 'ready', delegate: 'CPU' });
    } catch (err) {
      post({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
  }
}

function detect(id: number, frame: ImageBitmap, timestamp: number): void {
  const { width, height } = frame;
  try {
    if (!detector) return;
    // MediaPipe requires strictly increasing timestamps in VIDEO mode.
    lastTimestamp = Math.max(timestamp, lastTimestamp + 1);
    const t0 = performance.now();
    const result = detector.detectForVideo(frame, lastTimestamp);
    const detections: Detection[] = [];
    for (const d of result.detections) {
      const bb = d.boundingBox;
      if (!bb || bb.height / height < MIN_BOX_HEIGHT) continue;
      detections.push({
        box: {
          x: bb.originX / width,
          y: bb.originY / height,
          w: bb.width / width,
          h: bb.height / height,
        },
        score: d.categories[0]?.score ?? 0,
      });
    }
    post({ type: 'result', id, detections, inferenceMs: performance.now() - t0 });
  } catch (err) {
    post({ type: 'error', message: String((err as Error)?.message ?? err) });
  } finally {
    frame.close();
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === 'init') void init(msg.baseUrl);
  else if (msg.type === 'detect') detect(msg.id, msg.frame, msg.timestamp);
};
