import { createSource, type InputSource } from './inputSource';

/** Nomor tombol pada tata letak "standard" di Gamepad API. */
const BUTTON = {
  a: 0,
  b: 1,
  y: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  rightStick: 11,
} as const;
const STICK_DEADZONE = 0.12;
const STICK_CURVE = 1.6;
const TRIGGER_DEADZONE = 0.05;
const RESET_HOLD_S = 0.6;
const IDLE = createSource('gamepad');

function shapeStick(raw: number): number {
  const amount = Math.max(0, Math.abs(raw) - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  return Math.sign(raw) * Math.min(1, amount) ** STICK_CURVE;
}

export interface GamepadInput {
  source: InputSource;
  /** Stik kanan, untuk lihat sekitar. */
  lookStick: { x: number; y: number };
  update(dt: number): void;
}

export function createGamepad(): GamepadInput {
  const source = createSource('gamepad');
  const lookStick = { x: 0, y: 0 };
  const held = { up: false, down: false, camera: false };
  let resetHeld = 0;
  return {
    source,
    lookStick,
    update(dt) {
      const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
      if (!pad) {
        Object.assign(source, IDLE);
        lookStick.x = 0;
        lookStick.y = 0;
        return;
      }
      const pressed = (button: number) => pad.buttons[button]?.pressed ?? false;
      const trigger = (button: number) => {
        const value = pad.buttons[button]?.value ?? 0;
        return value > TRIGGER_DEADZONE ? value : 0;
      };
      source.steer = shapeStick(pad.axes[0] ?? 0);
      source.throttle = trigger(BUTTON.rightTrigger);
      source.brake = trigger(BUTTON.leftTrigger);
      source.handbrake = pressed(BUTTON.a);
      source.behind = pressed(BUTTON.rightStick);
      lookStick.x = shapeStick(pad.axes[2] ?? 0);
      lookStick.y = shapeStick(pad.axes[3] ?? 0);
      const up = pressed(BUTTON.rightBumper);
      const down = pressed(BUTTON.leftBumper);
      if (up && !held.up) source.shift = 1;
      if (down && !held.down) source.shift = -1;
      const camera = pressed(BUTTON.y);
      if (camera && !held.camera) source.camera = true;
      Object.assign(held, { up, down, camera });
      const before = resetHeld;
      resetHeld = pressed(BUTTON.b) ? resetHeld + dt : 0;
      if (before < RESET_HOLD_S && resetHeld >= RESET_HOLD_S) source.reset = true;
      source.active =
        source.steer !== 0 ||
        lookStick.x !== 0 ||
        lookStick.y !== 0 ||
        pad.buttons.some((button) => button.pressed);
    },
  };
}
