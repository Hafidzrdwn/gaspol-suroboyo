import { signal } from '@preact/signals';
import type { ControlInput } from '../sim/types';
import { createGamepad } from './gamepad';
import type { InputDevice, InputSource } from './inputSource';
import { createKeyboard } from './keyboard';
import { createTouch, type TouchInput } from './touch/touchInput';

export interface DriverInput {
  control: ControlInput;
  touch: TouchInput;
  /** Membaca semua alat sekali per frame. */
  update(dt: number): void;
  /** Dipanggil setelah satu langkah sim memakai permintaan pindah gigi. */
  shiftUsed(): void;
  takeReset(): boolean;
  dispose(): void;
}

const startsWithTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false } as const;

/** Alat yang terakhir dipakai, menentukan petunjuk dan tombol yang tampil. */
export const lastDevice = signal<InputDevice>(startsWithTouch() ? 'touch' : 'keyboard');

/** Nilai terkuat dari semua alat yang dipakai. */
function combine(sources: readonly InputSource[], control: ControlInput): void {
  Object.assign(control, IDLE);
  for (const { steer, throttle, brake, handbrake } of sources) {
    if (Math.abs(steer) > Math.abs(control.steer)) control.steer = steer;
    control.throttle = Math.max(control.throttle, throttle);
    control.brake = Math.max(control.brake, brake);
    control.handbrake ||= handbrake;
  }
}

export function createDriverInput(): DriverInput {
  const keyboard = createKeyboard();
  const gamepad = createGamepad();
  const touch = createTouch();
  const devices = [keyboard, gamepad, touch];
  const sources = devices.map(({ source }) => source);
  const control: ControlInput = { ...IDLE, clutch: 0, shift: 0 };
  return {
    control,
    touch,
    update(dt) {
      for (const device of devices) {
        device.update(dt);
        if (device.source.active) lastDevice.value = device.source.device;
        if (device.source.shift !== 0) control.shift = device.source.shift;
        device.source.shift = 0;
      }
      combine(sources, control);
    },
    shiftUsed() {
      control.shift = 0;
    },
    takeReset() {
      const wanted = sources.some(({ reset }) => reset);
      for (const source of sources) source.reset = false;
      return wanted;
    },
    dispose: keyboard.dispose,
  };
}
