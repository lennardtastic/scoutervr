/** Maps the headset camera image onto the eye's view. Tuned by hand per device. */
export interface Calibration {
  /** Horizontal field of view of the camera image (degrees). */
  hfovDeg: number;
  /** Extra yaw / pitch applied to detections (degrees; +x right, +y up). */
  offsetXDeg: number;
  offsetYDeg: number;
}

export const DEFAULT_CALIBRATION: Readonly<Calibration> = Object.freeze({
  hfovDeg: 80,
  offsetXDeg: 0,
  offsetYDeg: 0,
});

export const CALIBRATION_LIMITS: Record<
  keyof Calibration,
  { min: number; max: number; step: number }
> = {
  hfovDeg: { min: 40, max: 120, step: 2 },
  offsetXDeg: { min: -20, max: 20, step: 0.5 },
  offsetYDeg: { min: -20, max: 20, step: 0.5 },
};

export function clampCalibration(key: keyof Calibration, value: number): number {
  const { min, max, step } = CALIBRATION_LIMITS[key];
  const snapped = Math.round(value / step) * step;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(2))));
}
