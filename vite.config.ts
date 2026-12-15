import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { resolve } from 'node:path';

// `base: './'` keeps asset URLs relative so the build works from any
// GitHub Pages sub-path (https://<user>.github.io/<repo>/).
export default defineConfig(({ command }) => ({
  base: './',
  // Self-signed HTTPS for LAN testing on the Quest (WebXR/camera need a secure context).
  // Set NO_SSL=1 when using `adb reverse` + http://localhost instead.
  plugins: command === 'serve' && !process.env.NO_SSL ? [basicSsl()] : [],
  server: { host: true, port: 5173 },
  // The detector worker must stay an ES module (MediaPipe loads its WASM via import()).
  worker: { format: 'es' },
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        cameraSpike: resolve(import.meta.dirname, 'spike/camera.html'),
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
