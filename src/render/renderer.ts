import { ACESFilmicToneMapping, PerspectiveCamera, type Scene, WebGLRenderer } from 'three';

const NEAR_M = 0.3;
const FAR_M = 1500;
const MAX_PIXEL_RATIO = { phone: 1.5, laptop: 2 } as const;

export interface View {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  /** `overlay` digambar di atas dunia dengan kedalaman yang dikosongkan. */
  render(scene: Scene, overlay: { scene: Scene; camera: PerspectiveCamera } | null): void;
  dispose(): void;
}

export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const camera = new PerspectiveCamera(60, 1, NEAR_M, FAR_M);
  const isPhone = matchMedia('(pointer: coarse)').matches;
  renderer.toneMapping = ACESFilmicToneMapping;
  // Statistik dijumlahkan dari dunia dan kokpit.
  renderer.info.autoReset = false;
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO[isPhone ? 'phone' : 'laptop']));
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
    render(scene, overlay) {
      renderer.info.reset();
      renderer.autoClear = true;
      renderer.render(scene, camera);
      if (!overlay) return;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlay.scene, overlay.camera);
    },
    dispose() {
      observer.disconnect();
      renderer.dispose();
    },
  };
}
