import { HUD_H, HUD_W, PANEL_H, PANEL_W, RADIUS } from '../hud/Hud';
import type { Rect } from '../hud/ui';
import { clampCalibration, type Calibration } from './calibration';
import type { Box } from './types';

export { DEFAULT_CALIBRATION, type Calibration } from './calibration';

/** Head rotation since the frame was captured, as an angular shift (radians). */
export interface AngularShift {
  yaw: number;
  pitch: number;
}

const DEG = Math.PI / 180;
const NO_SHIFT: AngularShift = { yaw: 0, pitch: 0 };

/**
 * Projects a normalized image point from the head-mounted camera onto the
 * curved HUD (a cylinder of radius RADIUS around the eye), in canvas pixels.
 */
export function projectPointXR(
  u: number,
  v: number,
  aspect: number,
  calib: Calibration,
  shift: AngularShift = NO_SHIFT,
): { x: number; y: number } {
  const tanH = Math.tan((calib.hfovDeg * DEG) / 2);
  const tanV = tanH / aspect;
  // Ray through the pixel on the camera's image plane at z = -1.
  const tx = (u - 0.5) * 2 * tanH;
  const ty = (0.5 - v) * 2 * tanV;
  const yaw = Math.atan(tx) + calib.offsetXDeg * DEG + shift.yaw;
  const elevation = Math.atan(ty / Math.hypot(1, tx)) + calib.offsetYDeg * DEG + shift.pitch;
  // Arc length horizontally; height where the ray meets the cylinder vertically.
  const arc = RADIUS * yaw;
  const height = RADIUS * Math.tan(elevation);
  return {
    x: HUD_W / 2 + (arc / PANEL_W) * HUD_W,
    y: HUD_H / 2 - (height / PANEL_H) * HUD_H,
  };
}

/** Projects a normalized camera box to an axis-aligned HUD rect (via its corners). */
export function projectBoxXR(
  box: Box,
  aspect: number,
  calib: Calibration,
  shift: AngularShift = NO_SHIFT,
): Rect {
  const corners = [
    projectPointXR(box.x, box.y, aspect, calib, shift),
    projectPointXR(box.x + box.w, box.y, aspect, calib, shift),
    projectPointXR(box.x, box.y + box.h, aspect, calib, shift),
    projectPointXR(box.x + box.w, box.y + box.h, aspect, calib, shift),
  ];
  return boundsOf(corners);
}

/**
 * Desktop: the video fills the HUD's 16:9 box with `object-fit: cover`,
 * optionally mirrored.
 */
export function projectBoxDesktop(
  box: Box,
  videoW: number,
  videoH: number,
  mirrored: boolean,
): Rect {
  const scale = Math.max(HUD_W / videoW, HUD_H / videoH);
  const dispW = videoW * scale;
  const dispH = videoH * scale;
  const cropX = (dispW - HUD_W) / 2;
  const cropY = (dispH - HUD_H) / 2;
  const x = mirrored ? 1 - box.x - box.w : box.x;
  return { x: x * dispW - cropX, y: box.y * dispH - cropY, w: box.w * dispW, h: box.h * dispH };
}

/**
 * Angular shift of a point that was straight ahead at capture time, given the
 * head rotation then and now (quaternions as [x, y, z, w]).
 */
export function headShift(capture: ArrayLike<number>, now: ArrayLike<number>): AngularShift {
  // v = conj(now) * capture * (0, 0, -1)
  const v = rotate(multiply(conjugate(now), capture), [0, 0, -1]);
  return { yaw: Math.atan2(v[0], -v[2]), pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])) };
}

function boundsOf(points: { x: number; y: number }[]): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

type Q = [number, number, number, number];

function conjugate(q: ArrayLike<number>): Q {
  return [-q[0], -q[1], -q[2], q[3]];
}

function multiply(a: ArrayLike<number>, b: ArrayLike<number>): Q {
  const [ax, ay, az, aw] = [a[0], a[1], a[2], a[3]];
  const [bx, by, bz, bw] = [b[0], b[1], b[2], b[3]];
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function rotate(q: Q, v: [number, number, number]): [number, number, number] {
  const [x, y, z, w] = q;
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}

/** Inverse of the XR projection's angle → canvas mapping (radians). */
function canvasToAngles(p: { x: number; y: number }): { yaw: number; elevation: number } {
  const arc = ((p.x - HUD_W / 2) / HUD_W) * PANEL_W;
  const height = ((HUD_H / 2 - p.y) / HUD_H) * PANEL_H;
  return { yaw: arc / RADIUS, elevation: Math.atan(height / RADIUS) };
}

/**
 * Point-to-align: returns calibration offsets that move a bracket centred at
 * `from` (HUD canvas px) to `to` (where the user pointed at the real person).
 */
export function alignOffsets(
  calib: Calibration,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Calibration {
  const a = canvasToAngles(from);
  const b = canvasToAngles(to);
  return {
    ...calib,
    offsetXDeg: clampCalibration('offsetXDeg', calib.offsetXDeg + (b.yaw - a.yaw) / DEG),
    offsetYDeg: clampCalibration(
      'offsetYDeg',
      calib.offsetYDeg + (b.elevation - a.elevation) / DEG,
    ),
  };
}
