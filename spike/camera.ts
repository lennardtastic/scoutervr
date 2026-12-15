/**
 * Phase 0 spike: can a web page on Quest 3 read passthrough-camera frames, and
 * do they keep flowing during an immersive-ar session?
 *
 * Checks:
 *  A. getUserMedia: which video inputs exist, labels, resolution, fps.
 *  B. Inside immersive-ar: does the <video> keep producing frames (counted via
 *     requestVideoFrameCallback) while we render it on a head-locked quad?
 *  C. WebXR Raw Camera Access: is the 'camera-access' feature granted?
 */
import * as THREE from 'three';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const logEl = $<HTMLPreElement>('log');
const video = $<HTMLVideoElement>('video');
const lines: string[] = [];

function log(msg: string) {
  const line = `[${(performance.now() / 1000).toFixed(1)}s] ${msg}`;
  lines.push(line);
  logEl.textContent = lines.join('\n');
  xrPanel?.draw(lines.slice(-14));
  console.log(line);
}

log(`UA: ${navigator.userAgent}`);
log(`secureContext=${window.isSecureContext} xr=${'xr' in navigator}`);

// ---- A. getUserMedia ----------------------------------------------------------
let frames = 0;
function countFrames() {
  frames++;
  video.requestVideoFrameCallback(countFrames);
}

async function startStream(deviceId?: string) {
  (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  const stream = await navigator.mediaDevices.getUserMedia({
    video: deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } }
      : { width: { ideal: 1280 }, height: { ideal: 960 } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  const track = stream.getVideoTracks()[0];
  log(`stream: "${track.label}" settings=${JSON.stringify(track.getSettings())}`);
  frames = 0;
  video.requestVideoFrameCallback(countFrames);
  setTimeout(() => log(`fps (2D page, 3s avg): ${(frames / 3).toFixed(1)}`), 3000);
}

$('list').addEventListener('click', async () => {
  try {
    // Labels are only exposed after a permission grant, so open a default stream first.
    await startStream();
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === 'videoinput',
    );
    log(`videoinputs: ${devices.length}`);
    const box = $('devices');
    box.replaceChildren();
    devices.forEach((d, i) => {
      log(`  #${i} label="${d.label}" id=${d.deviceId.slice(0, 12)}…`);
      const b = document.createElement('button');
      b.textContent = `Use #${i}: ${d.label || 'unnamed'}`;
      b.onclick = () => startStream(d.deviceId).catch((e) => log(`ERR ${e}`));
      box.appendChild(b);
    });
  } catch (e) {
    log(`getUserMedia ERR: ${(e as Error).name}: ${(e as Error).message}`);
  }
});

// ---- B + C. Immersive session ---------------------------------------------------
class XRPanel {
  canvas = document.createElement('canvas');
  ctx = this.canvas.getContext('2d')!;
  texture = new THREE.CanvasTexture(this.canvas);
  constructor() {
    this.canvas.width = 1024;
    this.canvas.height = 512;
  }
  draw(text: string[]) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = '#39ff6a';
    ctx.font = '22px monospace';
    text.forEach((t, i) => ctx.fillText(t.slice(0, 80), 12, 32 + i * 34));
    this.texture.needsUpdate = true;
  }
}
let xrPanel: XRPanel | null = null;

$('copy').addEventListener('click', () => navigator.clipboard.writeText(lines.join('\n')));

$('xr').addEventListener('click', async () => {
  if (!navigator.xr) return log('navigator.xr missing');
  if (!video.srcObject) return log('start a camera stream first (step 1)');

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.xr.enabled = true;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  scene.add(camera);

  const videoTex = new THREE.VideoTexture(video);
  videoTex.colorSpace = THREE.SRGBColorSpace;
  const aspect = video.videoWidth / video.videoHeight || 4 / 3;
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6 * aspect, 0.6),
    new THREE.MeshBasicMaterial({ map: videoTex }),
  );
  quad.position.set(-0.35, 0, -1.2);
  camera.add(quad);

  xrPanel = new XRPanel();
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.4),
    new THREE.MeshBasicMaterial({ map: xrPanel.texture, transparent: true }),
  );
  panel.position.set(0.45, 0, -1.2);
  camera.add(panel);

  let session: XRSession;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['camera-access', 'hand-tracking'],
    });
  } catch (e) {
    return log(`requestSession ERR: ${(e as Error).message}`);
  }
  const enabled = (session as XRSession & { enabledFeatures?: string[] }).enabledFeatures;
  log(`XR enabledFeatures: ${JSON.stringify(enabled ?? 'n/a')}`);
  log(`C. camera-access granted: ${enabled?.includes('camera-access') ?? 'unknown'}`);

  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);

  frames = 0;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    log(`B. fps in XR: ${((frames * 1000) / (now - last)).toFixed(1)} paused=${video.paused}`);
    frames = 0;
    last = now;
  }, 2000);

  // Probe raw camera access per frame (WebXR Raw Camera Access module).
  let probed = false;
  renderer.setAnimationLoop((_t, frame) => {
    if (frame && !probed) {
      probed = true;
      const pose = frame.getViewerPose(renderer.xr.getReferenceSpace()!);
      const cam = (pose?.views[0] as XRView & { camera?: { width: number; height: number } })
        ?.camera;
      log(`C. XRView.camera: ${cam ? `${cam.width}x${cam.height}` : 'absent'}`);
    }
    renderer.render(scene, camera);
  });

  session.addEventListener('end', () => {
    clearInterval(timer);
    renderer.setAnimationLoop(null);
    renderer.domElement.remove();
    xrPanel = null;
    log('XR session ended');
  });
});
