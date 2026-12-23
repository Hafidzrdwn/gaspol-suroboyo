import type { GUI } from 'lil-gui';
import type { Drive } from '../game/drive';
import { CAMERA_MODES, type CameraMode } from '../render/camera/cameraModes';

const MODE_NAMES: Record<CameraMode, string> = {
  chase: 'Kejar',
  far: 'Jauh',
  rider: 'Pengendara',
  wheel: 'Roda',
};

export function addCameraControls(gui: GUI, { stage, session }: Drive): void {
  const folder = gui.addFolder('Kamera');
  const choice = {
    get mode() {
      return stage.mode;
    },
    set mode(mode: CameraMode) {
      stage.setMode(mode, session.visual);
    },
  };
  const options = Object.fromEntries(CAMERA_MODES.map((mode) => [MODE_NAMES[mode], mode]));
  folder.add(choice, 'mode', options).name('Kamera (C)').listen();
  folder.add(stage.feel, 'shake', 0, 2, 0.05).name('Guncangan');
  folder.add(stage.feel, 'fovOffsetDeg', -15, 15, 1).name('Tambahan FOV');
  folder.add(stage.feel, 'horizonTilt', 0, 1, 0.05).name('Kemiringan cakrawala');
}
