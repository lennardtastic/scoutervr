import * as THREE from 'three';

/**
 * A plane bent into a cylinder segment centred on the viewer, so every point of
 * the HUD is the same distance from the eye (no stretched edges).
 */
export function createCurvedPanelGeometry(
  width: number,
  height: number,
  radius: number,
  segments = 48,
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, height, segments, 1);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const angle = pos.getX(i) / radius; // arc length → angle
    pos.setXYZ(i, radius * Math.sin(angle), pos.getY(i), -radius * Math.cos(angle));
  }
  pos.needsUpdate = true;
  geometry.computeBoundingSphere();
  return geometry;
}
