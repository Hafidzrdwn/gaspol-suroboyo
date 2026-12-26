import { ACESFilmicToneMapping, PerspectiveCamera, type Scene, WebGLRenderer } from 'three';
import type { Film } from './film';
import { PLAYER_ONLY_LAYER } from './layers';
import type { Daylight } from './sky/daylight';

const NEAR_M = 0.3;
const FAR_M = 1500;

export interface Overlay {
  scene: Scene;
  camera: PerspectiveCamera;
}

export interface View {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  setMaxPixelRatio(ratio: number): void;
  /** Pendar layar penuh. Kodenya baru diunduh saat pertama kali dinyalakan. */
  setBloom(on: boolean): void;
  render(world: Daylight, overlay: Overlay | null): void;
  dispose(): void;
}

/** Kokpit digambar di atas dunia dengan kedalaman yang dikosongkan. */
export function drawLayers(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  overlay: Overlay | null,
): void {
  renderer.autoClear = true;
  renderer.render(scene, camera);
  if (!overlay) return;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(overlay.scene, overlay.camera);
  renderer.autoClear = true;
}

/** Kode pendar layar penuh baru diunduh saat pertama kali dinyalakan. */
class FilmSlot {
  current: Film | null = null;
  private isWanted = false;
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
  }

  set(on: boolean): void {
    this.isWanted = on;
    if (on) {
      // Tanpa jaringan, dunia tetap tergambar tanpa pendar ini.
      this.load().catch(() => undefined);
      return;
    }
    this.current?.dispose();
    this.current = null;
  }

  private async load(): Promise<void> {
    if (this.current) return;
    const { Film } = await import('./film');
    if (this.isWanted) this.current ??= new Film(this.renderer);
  }
}

export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const camera = new PerspectiveCamera(60, 1, NEAR_M, FAR_M);
  camera.layers.enable(PLAYER_ONLY_LAYER);
  let maxPixelRatio = 1;
  const film = new FilmSlot(renderer);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  // Statistik dijumlahkan dari dunia dan kokpit.
  renderer.info.autoReset = false;
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    renderer,
    camera,
    setMaxPixelRatio(ratio) {
      maxPixelRatio = ratio;
      resize();
    },
    setBloom: (on) => film.set(on),
    render(world, overlay) {
      renderer.info.reset();
      if (film.current) film.current.render(world, camera, overlay);
      else drawLayers(renderer, world.scene, camera, overlay);
    },
    dispose() {
      film.set(false);
      observer.disconnect();
      renderer.dispose();
    },
  };
}
