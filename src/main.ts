import * as THREE from 'three';
import { Sfx } from './audio/sfx';
import { CameraFeed } from './camera/feed';
import { LocationService } from './geo/location';
import { attachDesktopInput } from './hud/desktopInput';
import { Hud } from './hud/Hud';
import { loadHudFonts } from './hud/fonts';
import { Clock } from './hud/widgets/Clock';
import { Frame } from './hud/widgets/Frame';
import { ScanButton } from './hud/widgets/ScanButton';
import { TargetOverlay } from './hud/widgets/TargetOverlay';
import { GpsReadout } from './hud/widgets/GpsReadout';
import { HealthBar } from './hud/widgets/HealthBar';
import { SettingsButton } from './hud/widgets/SettingsButton';
import { SettingsModal } from './hud/widgets/SettingsModal';
import { setThemeColor } from './hud/theme';
import { Lens } from './render/lens';
import { RAMP_MS } from './scout/powerLevel';
import { alignOffsets } from './scout/projection';
import { Scout } from './scout/Scout';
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

const settings = new SettingsStore();

// Sound: synthesized scouter effects. Audio may only start after a user gesture.
const sfx = new Sfx(document.baseURI, RAMP_MS / 1000);
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => sfx.unlock(), { capture: true });
}

// Auto-scout: camera → detector worker → tracker → power readings.
const scout = new Scout(
  cameraFeed,
  {
    isXR: () => renderer.xr.isPresenting,
    headQuat: () => camera.quaternion.toArray(),
    calibration: () => settings.get().calibration,
    persistent: () => settings.get().persistentTracking,
  },
  {
    // A 9000 reading is a shock to the system (at most one hit per 1.5 s, so a crowd
    // locking at once doesn't wipe out the bar).
    onRampStart: () => sfx.play('ramp'),
    onLock: () => {
      sfx.play('lock');
      if (settings.get().health && health.timeSinceHit > 1.5) health.hit(0.08);
    },
  },
);
scout.start();
hud.add(new TargetOverlay(scout));
hud.add(new ScanButton(scout, () => scout.scan(performance.now())));

// Input: controller rays (+ hand pinch when enabled) in XR, mouse on desktop.
const xrInput = new XRPointerInput(renderer, scene, hud.mesh, (p) => {
  sfx.unlock(); // an XR select is a user gesture too
  if (hud.click(p.x, p.y)) sfx.play('click');
});
attachDesktopInput(hud, () => sfx.play('click'));

/** Whether the running XR session requested hand tracking (null: not in XR). */
let sessionHands: boolean | null = null;

// Settings: gear button + modal (added last so the modal is on top).
const modal = new SettingsModal(
  settings,
  (key) =>
    // Hand tracking can only be requested when the session starts.
    key === 'handTracking' && sessionHands === false && settings.get().handTracking
      ? 're-enter XR to apply'
      : null,
  // Point-to-align: shift the calibration so the bracket centre lands where you pointed.
  (p) => {
    const target = scout.targets[0];
    if (!target || !renderer.xr.isPresenting) return;
    const from = { x: target.rect.x + target.rect.w / 2, y: target.rect.y + target.rect.h / 2 };
    const s = settings.get();
    settings.update({ calibration: alignOffsets(s.calibration, from, p) });
  },
);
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
  scout.setAutoMode(s.autoScout);
  xrInput.allowHands = s.handTracking;
  sfx.enabled = s.sounds;
  if (!s.sounds) sfx.stopRamp();
});

const status = document.createElement('div');
status.className = 'status';
app.appendChild(status);

detectXRSupport().then((support) => {
  status.textContent = `XR: ${support}`;
  app.appendChild(
    createEnterButton(
      renderer,
      support,
      () => ({ handTracking: settings.get().handTracking }),
      (session, options) => {
        sessionHands = options?.handTracking ?? null;
        status.textContent = session ? 'XR: running' : `XR: ${support}`;
        hud.setMode(session ? 'xr' : 'desktop');
        hud.setPointers([]);
      },
    ),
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
  const now = performance.now();
  scout.update(now);
  hud.frame(now);
  renderer.render(scene, camera);
});
