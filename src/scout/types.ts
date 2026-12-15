/** Axis-aligned box in normalized [0, 1] image coordinates (origin top-left). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Detection {
  box: Box;
  score: number;
}

export type ToWorker =
  | { type: 'init'; baseUrl: string }
  | { type: 'detect'; id: number; frame: ImageBitmap; timestamp: number };

export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'error'; message: string }
  | { type: 'result'; id: number; detections: Detection[]; inferenceMs: number };
