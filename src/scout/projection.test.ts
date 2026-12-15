import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HUD_H, HUD_W, PANEL_W, RADIUS } from '../hud/Hud';
import {
  alignOffsets,
  DEFAULT_CALIBRATION,
  headShift,
  projectBoxDesktop,
  projectBoxXR,
  projectPointXR,
} from './projection';

const calib = { ...DEFAULT_CALIBRATION, hfovDeg: 90 };

describe('projectPointXR', () => {
  it('maps the image centre to the HUD centre', () => {
    const p = projectPointXR(0.5, 0.5, 4 / 3, calib);
    expect(p.x).toBeCloseTo(HUD_W / 2);
    expect(p.y).toBeCloseTo(HUD_H / 2);
  });

  it('maps the right image edge to the angle of half the FOV', () => {
    // hfov 90° → right edge is 45° to the right → arc = R * π/4
    const p = projectPointXR(1, 0.5, 4 / 3, calib);
    expect(p.x).toBeCloseTo(HUD_W / 2 + ((RADIUS * Math.PI) / 4 / PANEL_W) * HUD_W);
  });

  it('puts the top of the image above the centre', () => {
    expect(projectPointXR(0.5, 0, 4 / 3, calib).y).toBeLessThan(HUD_H / 2);
  });

  it('applies calibration offsets', () => {
    const base = projectPointXR(0.5, 0.5, 4 / 3, calib);
    const moved = projectPointXR(0.5, 0.5, 4 / 3, { ...calib, offsetXDeg: 5, offsetYDeg: 5 });
    expect(moved.x).toBeGreaterThan(base.x);
    expect(moved.y).toBeLessThan(base.y);
  });
});

describe('projectBoxXR', () => {
  it('produces a box containing the projected centre', () => {
    const r = projectBoxXR({ x: 0.4, y: 0.3, w: 0.2, h: 0.4 }, 4 / 3, calib);
    const c = projectPointXR(0.5, 0.5, 4 / 3, calib);
    expect(r.x).toBeLessThan(c.x);
    expect(r.x + r.w).toBeGreaterThan(c.x);
    expect(r.y).toBeLessThan(c.y);
    expect(r.y + r.h).toBeGreaterThan(c.y);
  });
});

describe('projectBoxDesktop', () => {
  it('maps a full-frame 16:9 box to the whole HUD', () => {
    const r = projectBoxDesktop({ x: 0, y: 0, w: 1, h: 1 }, 1280, 720, false);
    expect(r.x).toBeCloseTo(0);
    expect(r.y).toBeCloseTo(0);
    expect(r.w).toBeCloseTo(HUD_W);
    expect(r.h).toBeCloseTo(HUD_H);
  });

  it('crops 4:3 video vertically (object-fit: cover)', () => {
    const r = projectBoxDesktop({ x: 0, y: 0, w: 1, h: 1 }, 640, 480, false);
    expect(r.w).toBeCloseTo(HUD_W);
    expect(r.h).toBeGreaterThan(HUD_H);
    expect(r.y).toBeLessThan(0);
  });

  it('mirrors horizontally', () => {
    const r = projectBoxDesktop({ x: 0, y: 0, w: 0.25, h: 1 }, 1280, 720, true);
    expect(r.x).toBeCloseTo(HUD_W * 0.75);
  });
});

describe('headShift', () => {
  const q = (yawDeg: number, pitchDeg = 0) =>
    new THREE.Quaternion()
      .setFromEuler(new THREE.Euler((pitchDeg * Math.PI) / 180, (yawDeg * Math.PI) / 180, 0, 'YXZ'))
      .toArray();

  it('is zero without head movement', () => {
    const s = headShift(q(10), q(10));
    expect(s.yaw).toBeCloseTo(0);
    expect(s.pitch).toBeCloseTo(0);
  });

  it('shifts content right when the head turns left', () => {
    // Positive yaw about +Y = turning left; the world appears to move right.
    expect(headShift(q(0), q(10)).yaw).toBeCloseTo((10 * Math.PI) / 180);
  });

  it('shifts content down when the head tilts up', () => {
    expect(headShift(q(0, 0), q(0, 8)).pitch).toBeCloseTo((-8 * Math.PI) / 180);
  });
});

describe('alignOffsets', () => {
  it('moves a projected point onto the pointed-at spot', () => {
    const start = { ...calib, offsetXDeg: 0, offsetYDeg: 0 };
    const from = projectPointXR(0.5, 0.5, 4 / 3, start);
    const to = { x: from.x + 120, y: from.y - 80 };
    const aligned = alignOffsets(start, from, to);
    const moved = projectPointXR(0.5, 0.5, 4 / 3, aligned);
    // Offsets snap to 0.5° steps (~13 px on the HUD), so allow that much slack.
    expect(Math.abs(moved.x - to.x)).toBeLessThan(14);
    expect(Math.abs(moved.y - to.y)).toBeLessThan(14);
    expect(aligned.hfovDeg).toBe(start.hfovDeg);
  });

  it('accumulates onto existing offsets', () => {
    const start = { ...calib, offsetXDeg: 2, offsetYDeg: -1 };
    const p = projectPointXR(0.5, 0.5, 4 / 3, start);
    expect(alignOffsets(start, p, p)).toEqual(start);
  });
});
