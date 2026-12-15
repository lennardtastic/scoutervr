# ScouterVR — Implementation Plan

A WebXR scouter HUD for Meta Quest 3, served as a static site from GitHub Pages.

## Decisions (agreed)

| #   | Topic        | Decision                                                                                                                                                                                                                                                                               |
| --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Monocolor    | **Hybrid.** Default is native passthrough plus a translucent tint layer. An optional "True mono" mode shows the headset camera feed (`getUserMedia`) on a quad with a single-colour shader. Detection always reads the camera feed. _True mono is deferred (2026-12-15); see Backlog._ |
| 2   | Stack        | **Three.js + TypeScript + Vite**                                                                                                                                                                                                                                                       |
| 3   | Detection    | **MediaPipe Tasks Vision** – EfficientDet-Lite0 object detector, filtered to `person`. WASM and model are bundled in the repo, so inference runs on-device with no network calls.                                                                                                      |
| 4   | Scan trigger | **The setting picks the mode.** Auto-scout ON: each new person is scanned automatically. OFF: the Scan button runs one scan. The Scan button is always visible.                                                                                                                        |
| 5   | Sound        | **Synthesized with Web Audio** (beeps, rising whine, lock blip). Optional override files in `public/sfx/` that you add yourself; these are gitignored.                                                                                                                                 |
| 6   | Health       | **Mock.** Starts at 100%, takes a hit on each scan, and slowly regenerates.                                                                                                                                                                                                            |
| 7   | HUD & input  | **Head-locked** curved panel about 1.2 m away. Input by controller ray **and** hand-tracking pinch.                                                                                                                                                                                    |
| –   | Power level  | Always locks at **9000** after the ramp animation.                                                                                                                                                                                                                                     |
| –   | Clock        | 24h `HH:MM:SS`, segment font (DSEG7, OFL licence).                                                                                                                                                                                                                                     |

## Technical constraints and how they are handled

- **Passthrough pixels can't be read in WebXR.** In `immersive-ar` the compositor draws passthrough behind the page. Workaround: Quest Browser can expose the headset cameras through `navigator.mediaDevices.getUserMedia` (Quest 3, recent Horizon OS). Phase 0 checks this on your device before anything else is built on it.
- **Camera and eye alignment.** Web pages get no camera intrinsics. Detection boxes are mapped to HUD space with an assumed camera FOV plus head pose. Calibration offsets and scale live in a hidden "Debug" section of settings.
- **Secure context.** WebXR, camera and geolocation all need HTTPS. GitHub Pages is HTTPS. Local development uses `vite --host` with `@vitejs/plugin-basic-ssl`, or `adb reverse tcp:5173 tcp:5173` with `http://localhost:5173` on the Quest.
- **Performance.** Detection runs in a **Web Worker** on `ImageBitmap` frames, throttled to about 10–15 fps, so the XR render loop stays at 72/90 Hz.
- **Desktop fallback.** Without XR, the same HUD renders full-screen over the laptop webcam. This makes auto-scout testable locally with no headset. Meta's Immersive Web Emulator (IWER) covers XR input on desktop.

## Architecture

```
src/
  main.ts                 # bootstrap, mode select (XR vs desktop preview)
  xr/session.ts           # immersive-ar session, reference spaces, enter/exit button
  xr/input.ts             # controller rays + hand pinch → unified pointer events
  camera/feed.ts          # getUserMedia (headset cam / webcam) → VideoTexture + ImageBitmap
  render/lens.ts          # monocolor tint overlay
  render/shaders/mono.glsl# luminance → single-colour ramp
  hud/Hud.ts              # curved head-locked panel; CanvasTexture-based 2D HUD
  hud/widgets/            # Clock, Gps, HealthBar, ScanButton, SettingsButton, Brackets, PowerReadout
  hud/SettingsModal.ts    # toggles/selectors drawn on HUD canvas, UV hit-testing
  scout/detector.worker.ts# MediaPipe ObjectDetector (person only)
  scout/tracker.ts        # IoU tracking → stable IDs (scan each person once)
  scout/powerLevel.ts     # state machine: idle → ramping → locked(9000)
  audio/sfx.ts            # Web Audio synth + optional file override
  state/settings.ts       # typed settings, localStorage persistence, reset
  state/health.ts         # mock health model (drain/regen)
  geo/location.ts         # watchPosition or mocked coordinates
public/
  mediapipe/wasm/         # vendored tasks-vision wasm (copied by script)
  models/efficientdet_lite0.tflite
  fonts/DSEG7Classic-Bold.woff2
.github/workflows/deploy.yml
```

**HUD rendering approach:** all HUD elements are drawn on one high-resolution 2D canvas. That canvas is a `CanvasTexture` on a slightly curved mesh parented to the XR camera. Pointer rays hit the mesh, and the hit UV is converted to canvas pixels to dispatch clicks. The same canvas is drawn as a fullscreen overlay in desktop mode, so all UI code is shared between XR and desktop.

### Settings (`localStorage["scoutervr.settings.v1"]`)

```ts
{
  monocolor: boolean; // default false
  monocolorColor: 'green' | 'red' | 'purple' | 'blue' | 'yellow'; // default 'green'
  autoScout: boolean; // default true
  sounds: boolean; // default true
  location: boolean; // default true
  health: boolean; // default true
  debug: {
    (fovDeg, offsetX, offsetY, scale);
  } // calibration
}
```

Stored settings are checked against the schema and merged over the defaults. `Reset settings` removes the key and reapplies the defaults.

### HUD layout

- **Top-right:** clock (DSEG7 segment font)
- **Top-left / under clock:** GPS `52.3676° N 4.9041° E`. Shows a `MOCK` tag when permission was denied or location is off. The mock position drifts slightly so it looks alive.
- **Left edge:** vertical segmented health bar
- **Bottom-centre:** Scan button
- **Bottom-right:** settings gear icon, which opens the modal
- **Over each detected person:** `[ ]` corner brackets, plus a power readout beside the box

### Auto-scout flow

1. The worker returns `person` boxes with score ≥ 0.5.
2. The tracker assigns stable IDs (IoU ≥ 0.3, with 1 s grace for lost tracks).
3. With auto-scout on, a new ID moves to `ramping`. With it off, the Scan button moves all visible IDs to `ramping`.
4. Ramp lasts about 2.5 s: the number climbs with jitter and an ease-in, while the synth whine rises and beeps tick.
5. `locked`: shows **9000**, plays the lock blip, gives a bracket flash and a small health hit.

## Phases and commits (conventional commits)

**Phase 0 – Scaffold and feasibility spike**

- `chore: initialize vite + typescript project` (ESLint, Prettier, Vitest)
- `chore: add commitlint and husky commit-msg hook`
- `ci: add github pages deploy workflow` (build → `actions/upload-pages-artifact` → `actions/deploy-pages`, `base: './'`)
- `feat(xr): enter immersive-ar session with passthrough`
- `spike(camera): verify headset camera via getUserMedia on Quest 3` → **go/no-go checkpoint.** If camera access fails, true mono and in-headset detection drop back to tint-only, and detection is limited to desktop.

**Phase 1 – HUD foundation**

- `feat(hud): head-locked curved canvas HUD with desktop overlay fallback`
- `feat(hud): segment-font clock in top-right`
- `feat(geo): gps readout with mocked fallback`
- `feat(hud): vertical health bar with mock drain/regen`

**Phase 2 – Input and settings**

- `feat(xr): controller ray + hand pinch pointer input`
- `feat(settings): typed localStorage settings store with reset`
- `feat(hud): settings button and modal with toggles/selectors`

**Phase 3 – Lens**

- `feat(render): monocolor tint overlay`

**Phase 4 – Auto-scout**

- `build: vendor mediapipe wasm and efficientdet model`
- `feat(scout): person detection web worker`
- `feat(scout): iou tracker and bbox→hud projection with calibration`
- `feat(hud): [ ] brackets around tracked persons`
- `feat(scout): power-level state machine and readout`
- `feat(hud): scan button and auto-scout mode switching`

**Phase 5 – Audio and polish**

- `feat(audio): web audio scouter synth with optional file override`
- `perf: throttle detection and reuse frame buffers`
- `docs: README with local dev, quest testing and deploy instructions`

## Testing

- **Unit (Vitest):** settings persistence and reset, tracker, power-level state machine, health model, mock GPS.
- **Desktop:** `npm run dev` runs the full app over the webcam, including real MediaPipe detection, entirely offline.
- **Emulated XR:** IWER for session, controller and hand input.
- **On device:** Quest 3 through LAN HTTPS or `adb reverse`, then through the GitHub Pages URL.

## Phase 0 findings (Quest 3, 2026-12-15) — GO

- **`getUserMedia` works:** the headset camera feed is live in Quest Browser, and it keeps updating inside an `immersive-ar` session. The video rendered on a head-locked quad moved with the head.
- **WebXR Raw Camera Access is not available:** `camera-access` is not granted and `XRView.camera` is absent. So `getUserMedia` is the only camera path.
- `requestVideoFrameCallback` reported about 120 fps in XR. That is likely the display refresh rather than the camera rate. The real camera rate gets measured in Phase 3.
- Still open: which physical camera (left/right) is returned, and the usable FOV for bbox projection. The default is calibrated by hand in Phase 4.

## Status (2026-12-15)

- Phases 0–4 are done and deployed. Phase 3 shipped the tint lens only (true mono deferred).
- **Model:** EfficientDet-Lite0 **float16** (7.2 MB) instead of int8. In a desktop test it scored people about 0.15 higher, which matters at the 0.4 threshold. Boxes under 12% of frame height are ignored.
- **Calibration:** the XR bracket alignment defaults to an 80° camera FOV with no offsets. Tune it on the device via Settings → Calibrate, then bake the values in as new defaults.
- **Next:** Phase 5 (Web Audio scouter sounds, perf pass, README).

## Backlog

- **True mono mode** (deferred): show the `getUserMedia` headset feed on a head-locked quad through a luminance → single-colour shader. Needs FOV/offset calibration so the feed lines up with the real view.
