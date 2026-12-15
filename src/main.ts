import * as THREE from 'three';
import { createEnterButton, detectXRSupport } from './xr/session';

const app = document.querySelector<HTMLDivElement>('#app')!;

// alpha: true + transparent clear → passthrough is visible behind the scene in immersive-ar.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
scene.add(camera); // children of the camera are head-locked

// Temporary head-locked reticle to prove passthrough + rendering work (replaced by the HUD).
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.03, 0.035, 48),
  new THREE.MeshBasicMaterial({ color: 0x39ff6a, transparent: true, opacity: 0.85 }),
);
reticle.position.set(0, 0, -1.2);
camera.add(reticle);

const status = document.createElement('div');
status.className = 'status';
app.appendChild(status);

detectXRSupport().then((support) => {
  status.textContent = `XR: ${support}`;
  app.appendChild(
    createEnterButton(renderer, support, (session) => {
      status.textContent = session ? 'XR: running' : `XR: ${support}`;
    }),
  );
});

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop((time) => {
  reticle.rotation.z = time / 1000;
  renderer.render(scene, camera);
});
