import * as THREE from 'three';
import { CameraFeed } from './camera/feed';
import { LocationService } from './geo/location';
import { attachDesktopInput } from './hud/desktopInput';
import { Hud } from './hud/Hud';
import { loadHudFonts } from './hud/fonts';
import { Clock } from './hud/widgets/Clock';
import { Frame } from './hud/widgets/Frame';
import { GpsReadout } from './hud/widgets/GpsReadout';
import { HealthBar } from './hud/widgets/HealthBar';
import { SettingsButton } from './hud/widgets/SettingsButton';
import { SettingsModal } from './hud/widgets/SettingsModal';
import { setThemeColor } from './hud/theme';
import { Lens } from './render/lens';
import { LENS_COLORS, SettingsStore } from './state/settings';
import { HealthModel } from './state/health';
import { XRPointerInput } from './xr/input';
import { createEnterButton, detectXRSupport } from './xr/session';

const app = document.querySelector<HTMLDivElement>('#app')!;

// alpha: true + transparent clear → passthrough is visible behind the scene in immersive-ar.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;

// Desktop layering (back → front): camera video, WebGL (lens tint), HUD canvas.
// The two stages share the same 16:9 box so detections line up with the video.
const backStage = document.createElement('div');
backStage.className = 'stage stage-back';
const frontStage = document.createElement('div');
frontStage.className = 'stage stage-front';
app.append(backStage, renderer.domElement, frontStage);

// Camera: ask early (in 2D) so the permission prompt isn't needed inside XR.
const cameraFeed = new CameraFeed();
backStage.appendChild(cameraFeed.video);
void cameraFeed.start();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
scene.add(camera); // children of the camera are head-locked

const lens = new Lens();
camera.add(lens.mesh);

const hud = new Hud(frontStage);
camera.add(hud.mesh);
hud.add(new Frame());
hud.add(new Clock());
void loadHudFonts();

// Ask for location up front, before entering XR, so the permission prompt is shown in 2D.
const location = new LocationService();
const gps = hud.add(new GpsReadout(location));

const health = new HealthModel();
const healthBar = hud.add(new HealthBar(health));

// Settings: gear button + modal (added last so the modal is on top).
const settings = new SettingsStore();
const modal = new SettingsModal(settings);
hud.add(new SettingsButton(() => modal.toggle()));
hud.add(modal);

settings.subscribe((s) => {
  // The HUD takes on the lens colour while monocolor is on; classic green otherwise.
  setThemeColor(s.monocolor ? LENS_COLORS[s.monocolorColor] : LENS_COLORS.green);
  lens.set(s.monocolor, LENS_COLORS[s.monocolorColor]);
  if (s.location) location.start();
  else location.stop();
  gps.visible = s.location;
  healthBar.visible = s.health;
});

// Desktop debug: press H to take a hit (scans will drive this in Phase 4).
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') health.hit(0.15);
});

// Input: controller rays + hand pinch in XR, mouse on desktop.
const xrInput = new XRPointerInput(renderer, scene, hud.mesh, (p) => hud.click(p.x, p.y));
attachDesktopInput(hud);

const status = document.createElement('div');
status.className = 'status';
app.appendChild(status);

detectXRSupport().then((support) => {
  status.textContent = `XR: ${support}`;
  app.appendChild(
    createEnterButton(renderer, support, (session) => {
      status.textContent = session ? 'XR: running' : `XR: ${support}`;
      hud.setMode(session ? 'xr' : 'desktop');
      hud.setPointers([]);
    }),
  );
});

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  if (renderer.xr.isPresenting) hud.setPointers(xrInput.update());
  hud.frame(performance.now());
  renderer.render(scene, camera);
});
