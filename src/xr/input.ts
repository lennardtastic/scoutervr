import * as THREE from 'three';
import { HUD_H, HUD_W } from '../hud/Hud';
import type { Point } from '../hud/widget';

const RAY_LENGTH = 3;

interface PointerSource {
  controller: THREE.XRTargetRaySpace;
  ray: THREE.Line;
  connected: boolean;
  /** Tracked hand (pinch) rather than a controller. */
  isHand: boolean;
  hit: Point | null;
}

function isHandSource(source: XRInputSource | undefined): boolean {
  return !!source?.hand || !!source?.profiles?.some((p) => p.includes('hand'));
}

/**
 * Pointer input against the HUD mesh in XR. Quest exposes tracked hands as input
 * sources with a system target ray and maps pinch to `select`, so controllers and
 * hands share one code path.
 */
export class XRPointerInput {
  /** When false, hand input sources are ignored (controllers only). */
  allowHands = false;
  private readonly sources: PointerSource[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly matrix = new THREE.Matrix4();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    private readonly target: THREE.Mesh,
    private readonly onSelect: (p: Point) => void,
  ) {
    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      const ray = createRayLine();
      controller.add(ray);
      scene.add(controller);

      const source: PointerSource = {
        controller,
        ray,
        connected: false,
        isHand: false,
        hit: null,
      };
      controller.addEventListener('connected', (e) => {
        source.connected = true;
        source.isHand = isHandSource(e.data);
      });
      controller.addEventListener('disconnected', () => {
        source.connected = false;
        source.hit = null;
      });
      // selectstart (trigger down / pinch start) feels more responsive than select (release).
      controller.addEventListener('selectstart', () => {
        if (source.hit && this.usable(source)) this.onSelect(source.hit);
      });
      this.sources.push(source);
    }
  }

  /** Raycasts every connected source against the HUD. Call once per frame. */
  update(): Point[] {
    const hits: Point[] = [];
    for (const s of this.sources) {
      s.hit = null;
      s.ray.visible = this.usable(s) && this.target.visible;
      if (!s.ray.visible) continue;

      this.matrix.identity().extractRotation(s.controller.matrixWorld);
      this.raycaster.ray.origin.setFromMatrixPosition(s.controller.matrixWorld);
      this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this.matrix);

      const hit = this.raycaster.intersectObject(this.target, false)[0];
      s.ray.scale.z = hit ? hit.distance / RAY_LENGTH : 1;
      if (hit?.uv) {
        s.hit = { x: hit.uv.x * HUD_W, y: (1 - hit.uv.y) * HUD_H };
        hits.push(s.hit);
      }
    }
    return hits;
  }

  private usable(s: PointerSource): boolean {
    return s.connected && (this.allowHands || !s.isHand);
  }
}

function createRayLine(): THREE.Line {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -RAY_LENGTH),
  ]);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  );
  line.visible = false;
  return line;
}
