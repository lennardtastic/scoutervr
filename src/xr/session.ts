import type { WebGLRenderer } from 'three';

export type XRSupport = 'immersive-ar' | 'immersive-vr' | 'none';

export interface SessionOptions {
  /** Request the 'hand-tracking' feature (can only be chosen at session start). */
  handTracking: boolean;
}

export function sessionInit({ handTracking }: SessionOptions): XRSessionInit {
  return {
    requiredFeatures: ['local-floor'],
    optionalFeatures: handTracking ? ['hand-tracking', 'bounded-floor'] : ['bounded-floor'],
  };
}

export async function detectXRSupport(): Promise<XRSupport> {
  if (!('xr' in navigator) || !navigator.xr) return 'none';
  try {
    if (await navigator.xr.isSessionSupported('immersive-ar')) return 'immersive-ar';
    if (await navigator.xr.isSessionSupported('immersive-vr')) return 'immersive-vr';
  } catch {
    /* insecure context or blocked by permissions policy */
  }
  return 'none';
}

/**
 * Starts an immersive session. With `immersive-ar` the Quest compositor draws
 * passthrough behind our (transparent) framebuffer.
 */
export async function startSession(
  renderer: WebGLRenderer,
  mode: Exclude<XRSupport, 'none'>,
  options: SessionOptions,
): Promise<XRSession> {
  const session = await navigator.xr!.requestSession(mode, sessionInit(options));
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);
  return session;
}

/** Creates the "ENTER SCOUTER" button; it toggles the session on and off. */
export function createEnterButton(
  renderer: WebGLRenderer,
  support: XRSupport,
  getOptions: () => SessionOptions,
  onSessionChange: (session: XRSession | null, options: SessionOptions | null) => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'enter-xr';

  if (support === 'none') {
    button.textContent = window.isSecureContext ? 'XR NOT AVAILABLE' : 'XR NEEDS HTTPS';
    button.disabled = true;
    return button;
  }

  let current: XRSession | null = null;
  const label = () => (button.textContent = current ? 'EXIT SCOUTER' : 'ENTER SCOUTER');
  label();

  button.addEventListener('click', async () => {
    if (current) {
      await current.end();
      return;
    }
    try {
      const options = getOptions();
      current = await startSession(renderer, support, options);
      current.addEventListener('end', () => {
        current = null;
        label();
        onSessionChange(null, null);
      });
      label();
      onSessionChange(current, options);
    } catch (err) {
      console.error('Failed to start XR session', err);
      button.textContent = 'XR FAILED – RETRY';
    }
  });

  return button;
}
