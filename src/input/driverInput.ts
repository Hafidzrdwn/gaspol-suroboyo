import { signal } from '@preact/signals';
import type { ControlInput } from '../sim/types';
import { createGamepad } from './gamepad';
import type { InputDevice, InputSource } from './inputSource';
import { createKeyboard } from './keyboard';
import { createLook, type LookState } from './lookInput';
import { createTouch, idlePads, type TouchInput } from './touch/touchInput';

export type DriverRequest = 'reset' | 'camera' | 'menu' | 'map';

export interface DriverInput {
  control: ControlInput;
  touch: TouchInput;
  look: LookState;
  /** Tombol layanan sedang ditahan. */
  readonly isActing: boolean;
  readonly isHonking: boolean;
  /** Membaca semua alat sekali per frame. */
  update(dt: number): void;
  /** Dipanggil setelah satu langkah sim memakai permintaan pindah gigi. */
  shiftUsed(): void;
  /** Mengambil permintaan sekali tekan, lalu menghapusnya. */
  take(request: DriverRequest): boolean;
  /** Selama menu terbuka, hanya permintaan menu yang dibaca. */
  setDriving(on: boolean): void;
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

function onTouch({ pointerType }: PointerEvent): void {
  if (pointerType === 'touch') lastDevice.value = 'touch';
}

export function createDriverInput(surface: HTMLElement): DriverInput {
  const look = createLook(surface);
  const keyboard = createKeyboard();
  const gamepad = createGamepad();
  const touch = createTouch();
  const devices = [keyboard, gamepad, touch];
  const sources = devices.map(({ source }) => source);
  addEventListener('pointerdown', onTouch);
  const control: ControlInput = { ...IDLE, clutch: 0, shift: 0 };
  return {
    control,
    touch,
    look: look.state,
    get isActing() {
      return sources.some(({ action }) => action);
    },
    get isHonking() {
      return sources.some(({ horn }) => horn);
    },
    update(dt) {
      for (const device of devices) {
        device.update(dt);
        if (device.source.active) lastDevice.value = device.source.device;
        if (device.source.shift !== 0) control.shift = device.source.shift;
        device.source.shift = 0;
      }
      combine(sources, control);
      look.state.behind = sources.some(({ behind }) => behind);
      look.update(gamepad.lookStick, dt);
    },
    shiftUsed() {
      control.shift = 0;
    },
    take(request) {
      const wanted = sources.some((source) => source[request]);
      for (const source of sources) source[request] = false;
      return wanted;
    },
    setDriving(on) {
      keyboard.enabled = on;
      Object.assign(touch.pads, idlePads());
    },
    dispose() {
      removeEventListener('pointerdown', onTouch);
      touch.tilt.dispose();
      keyboard.dispose();
      look.dispose();
    },
  };
}
