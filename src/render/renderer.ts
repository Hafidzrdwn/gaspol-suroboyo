import {
  ACESFilmicToneMapping,
  type Camera,
  PerspectiveCamera,
  type Scene,
  type Texture,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Film } from './film';
import { HeatShimmer } from './heatShimmer';
import { PLAYER_ONLY_LAYER } from './layers';
import type { Daylight } from './sky/daylight';

const NEAR_M = 0.3;
const FAR_M = 1500;
const COMPILE_POLL_MS = 10;

export interface Overlay {
  scene: Scene;
  camera: PerspectiveCamera;
}

export interface View {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  /** Dunia digambar ke gambar HDR dulu, bukan langsung ke kanvas. */
  readonly isHdr: boolean;
  /** `share` bagian dari resolusi itu, per sisi layar. */
  setPixels(maxPixelRatio: number, share: number): void;
  /** Pendar layar penuh. Kodenya baru diunduh saat pertama kali dinyalakan. */
  setBloom(on: boolean): void;
  /** Menyusun semua shader dunia dan kokpit di latar belakang, tanpa menahan layar. */
  compile(world: Daylight, overlay: Overlay, isHdr?: boolean): Promise<void>;
  render(world: Daylight, overlay: Overlay | null): void;
  dispose(): void;
}

/** Alat gambar satu layar. */
export interface Stage {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  shimmer: HeatShimmer;
}

/**
 * Kokpit digambar di atas dunia dengan kedalaman yang dikosongkan. `drawn` adalah gambar HDR yang sedang
 * dilukis, atau `null` kalau langsung ke kanvas.
 */
export function drawLayers(
  { renderer, camera, shimmer }: Stage,
  world: Daylight,
  overlay: Overlay | null,
  drawn: Texture | null,
): void {
  renderer.autoClear = true;
  renderer.render(world.scene, camera);
  shimmer.render(renderer, world, camera, drawn);
  if (!overlay) return;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(overlay.scene, overlay.camera);
  renderer.autoClear = true;
}

/** Shader untuk gambar HDR berbeda dari shader kanvas. */
function compileLayers(
  renderer: WebGLRenderer,
  layers: ReadonlyArray<{ scene: Scene; camera: Camera }>,
  isHdr: boolean,
): void {
  const target = isHdr ? new WebGLRenderTarget(1, 1) : null;
  renderer.setRenderTarget(target);
  for (const { scene, camera } of layers) renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  target?.dispose();
}

/** `compileAsync` milik three hanya menunggu shader terakhir tiap bahan. `isReady` belum ada di tipenya. */
async function allCompiled({ info }: WebGLRenderer): Promise<void> {
  const isReady = (program: unknown) => (program as { isReady(): boolean }).isReady();
  while (!(info.programs ?? []).every(isReady))
    await new Promise((done) => setTimeout(done, COMPILE_POLL_MS));
}

/** Kode pendar layar penuh baru diunduh saat pertama kali dinyalakan. */
class FilmSlot {
  current: Film | null = null;
  /** Selesai setelah kodenya terunduh atau gagal. */
  loading: Promise<void> = Promise.resolve();
  isWanted = false;
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
  }

  set(on: boolean): void {
    this.isWanted = on;
    if (on) {
      // Tanpa jaringan, dunia tetap tergambar tanpa pendar ini.
      this.loading = this.load().catch(() => undefined);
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

function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  // Statistik dijumlahkan dari dunia dan kokpit.
  renderer.info.autoReset = false;
  // Memeriksa galat membuat utas utama menunggu tiap shader selesai disusun.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  return renderer;
}

export function createView(canvas: HTMLCanvasElement): View {
  const renderer = createRenderer(canvas);
  const camera = new PerspectiveCamera(60, 1, NEAR_M, FAR_M);
  camera.layers.enable(PLAYER_ONLY_LAYER);
  let [maxPixelRatio, pixelShare] = [1, 1];
  const film = new FilmSlot(renderer);
  const stage = { renderer, camera, shimmer: new HeatShimmer() };
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio) * pixelShare);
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
    setPixels(ratio, share) {
      [maxPixelRatio, pixelShare] = [ratio, share];
      resize();
    },
    setBloom: (on) => film.set(on),
    get isHdr() {
      return film.current !== null;
    },
    async compile(world, overlay, isHdr = film.isWanted) {
      compileLayers(renderer, [{ scene: world.scene, camera }, overlay, stage.shimmer], isHdr);
      await Promise.all([film.loading, allCompiled(renderer)]);
    },
    render(world, overlay) {
      renderer.info.reset();
      renderer.toneMappingExposure = world.eye.exposure;
      if (film.current) film.current.render(stage, world, overlay);
      else drawLayers(stage, world, overlay, null);
    },
    dispose() {
      film.set(false);
      stage.shimmer.dispose();
      observer.disconnect();
      renderer.dispose();
    },
  };
}
