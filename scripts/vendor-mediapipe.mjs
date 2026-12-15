// Copies the MediaPipe Tasks Vision WASM runtime (ES-module variant, for use in a
// module Web Worker) from node_modules into public/, so it is served from our own
// origin. Runs before `dev` and `build`; the output is gitignored.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dest = join(root, 'public/mediapipe/wasm');
const files = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'];

mkdirSync(dest, { recursive: true });
for (const file of files) {
  const from = join(src, file);
  const to = join(dest, file);
  if (!existsSync(from)) {
    console.error(`[vendor-mediapipe] missing ${from} – run npm install`);
    process.exit(1);
  }
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
  copyFileSync(from, to);
  console.log(`[vendor-mediapipe] copied ${file}`);
}
