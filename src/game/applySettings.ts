import { effect } from '@preact/signals';
import { lastDevice } from '../input/driverInput';
import type { Drive } from './drive';
import { settings } from './saveGame';

/** Menerapkan pengaturan ke permainan setiap kali ada yang berubah. */
export function applySettings({ graphics, stage, session, input, feedback }: Drive): () => void {
  return effect(() => {
    const { quality, cameraShake, vibration, camera, shifting, touchLayout, wearAndFuel } = settings.value;
    if (graphics.mode !== quality) graphics.choose(quality);
    stage.feel.shake = Number(cameraShake);
    feedback.haptics.isOn = vibration;
    stage.useModes(camera, session.visual);
    session.manualShift = shifting[session.spec.cls][lastDevice.value] === 'manual';
    session.useConsequences(wearAndFuel);
    input.touch.layout = touchLayout;
  });
}
