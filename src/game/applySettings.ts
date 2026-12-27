import { effect } from '@preact/signals';
import { lastDevice } from '../input/driverInput';
import type { Drive } from './drive';
import { changeSettings, settings } from './saveGame';

/** Menerapkan pengaturan ke permainan setiap kali ada yang berubah. */
export function applySettings({ graphics, stage, session, input, feedback, scene }: Drive): () => void {
  graphics.onDetected = (detected) => changeSettings({ detected });
  return effect(() => {
    const { quality, fps, detected, cameraShake, vibration, camera } = settings.value;
    const { shifting, touchLayout, wearAndFuel, heat, traffic } = settings.value;
    if (graphics.mode !== quality || graphics.fpsMode !== fps) graphics.choose(quality, fps, detected);
    stage.feel.shake = Number(cameraShake);
    feedback.haptics.isOn = vibration;
    stage.useModes(camera, session.visual);
    session.manualShift = shifting[session.spec.cls][lastDevice.value] === 'manual';
    session.useConsequences(wearAndFuel);
    session.world.traffic?.choose(traffic);
    input.touch.layout = touchLayout;
    scene.effects.heat = heat !== 'off';
  });
}
