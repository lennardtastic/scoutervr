export type CameraState = 'idle' | 'starting' | 'live' | 'denied' | 'unavailable' | 'error';

const isQuest = () => /OculusBrowser|Quest/i.test(navigator.userAgent);

/**
 * Camera frames for detection. On Quest 3 the default getUserMedia device is a
 * headset passthrough camera (verified in the Phase 0 spike); on desktop it's the
 * webcam, which also serves as the preview background.
 */
export class CameraFeed {
  readonly video = document.createElement('video');
  state: CameraState = 'idle';
  /** Front-facing webcams are shown mirrored; detections must be flipped to match. */
  mirrored = false;
  private stream: MediaStream | null = null;

  constructor() {
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.className = 'camera-feed';
  }

  get ready(): boolean {
    return this.state === 'live' && this.video.readyState >= 2 && this.video.videoWidth > 0;
  }

  async start(): Promise<void> {
    if (this.state === 'starting' || this.state === 'live') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.state = 'unavailable';
      return;
    }
    this.state = 'starting';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      this.video.srcObject = this.stream;
      await this.video.play();
      const facing = this.stream.getVideoTracks()[0]?.getSettings().facingMode;
      this.mirrored = facing === 'user' || (!facing && !isQuest());
      this.video.classList.toggle('mirrored', this.mirrored);
      this.state = 'live';
    } catch (err) {
      const name = (err as DOMException).name;
      this.state =
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'unavailable'
            : 'error';
      console.warn('Camera start failed', err);
    }
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.state = 'idle';
  }
}
