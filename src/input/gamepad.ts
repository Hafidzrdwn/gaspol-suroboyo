import { createSource, type InputSource } from './inputSource';

/** Nomor tombol pada tata letak "standard" di Gamepad API. */
const BUTTON = { a: 0, b: 1, leftBumper: 4, rightBumper: 5, leftTrigger: 6, rightTrigger: 7 } as const;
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
  update(dt: number): void;
}

export function createGamepad(): GamepadInput {
  const source = createSource('gamepad');
  const held = { up: false, down: false };
  let resetHeld = 0;
  return {
    source,
    update(dt) {
      const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
      if (!pad) {
        Object.assign(source, IDLE);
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
      const up = pressed(BUTTON.rightBumper);
      const down = pressed(BUTTON.leftBumper);
      if (up && !held.up) source.shift = 1;
      if (down && !held.down) source.shift = -1;
      Object.assign(held, { up, down });
      const before = resetHeld;
      resetHeld = pressed(BUTTON.b) ? resetHeld + dt : 0;
      if (before < RESET_HOLD_S && resetHeld >= RESET_HOLD_S) source.reset = true;
      source.active = source.steer !== 0 || pad.buttons.some((button) => button.pressed);
    },
  };
}
