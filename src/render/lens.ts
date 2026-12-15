import * as THREE from 'three';

/** Distance of the lens quad from the eye (m). Must be nearer than any HUD content. */
const DISTANCE = 0.3;
/** Quad size (m): at 0.3 m a 3 m quad covers ~157°, well beyond the Quest 3 FOV. */
const SIZE = 3;
/** Centre / edge opacity: a vignette makes it read as a physical lens. */
const CENTER_ALPHA = 0.32;
const EDGE_ALPHA = 0.55;

/**
 * Monocolor "scouter lens". WebXR can't recolour passthrough pixels, but in
 * immersive-ar the frame is alpha-blended over passthrough, so a translucent
 * coloured layer in front of the eyes tints the whole view.
 */
export class Lens {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshBasicMaterial;

  constructor() {
    this.material = new THREE.MeshBasicMaterial({
      color: 0x39ff6a,
      alphaMap: createVignette(),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), this.material);
    this.mesh.position.set(0, 0, -DISTANCE);
    this.mesh.renderOrder = 500; // above world content, below the HUD (1000)
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  set(enabled: boolean, hex: string): void {
    this.mesh.visible = enabled;
    this.material.color.set(hex);
  }
}

/** Radial alpha gradient (alphaMap reads the green channel). */
function createVignette(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const level = (a: number) => {
    const v = Math.round(a * 255);
    return `rgb(${v},${v},${v})`;
  };
  // The visible field is only the middle part of the quad, so the ramp is compressed there.
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, level(CENTER_ALPHA));
  g.addColorStop(0.18, level(CENTER_ALPHA));
  g.addColorStop(0.4, level(EDGE_ALPHA));
  g.addColorStop(1, level(EDGE_ALPHA));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
