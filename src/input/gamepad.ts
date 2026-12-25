import { createSource, type InputSource } from './inputSource';

/** Nomor tombol pada tata letak "standard" di Gamepad API. */
const BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  view: 8,
  menu: 9,
  leftStick: 10,
  rightStick: 11,
} as const;
const STICK_DEADZONE = 0.12;
const STICK_CURVE = 1.6;
const TRIGGER_DEADZONE = 0.05;
const RESET_HOLD_S = 0.6;
const IDLE = createSource('gamepad');
const CENTERED = { x: 0, y: 0 } as const;
/** Tombol yang bekerja sekali saat mulai ditekan. */
const PRESSES = {
  up: BUTTON.rightBumper,
  down: BUTTON.leftBumper,
  camera: BUTTON.y,
  menu: BUTTON.menu,
  map: BUTTON.view,
} as const;
type Presses = Record<keyof typeof PRESSES, boolean>;

function shapeStick(raw: number): number {
  const amount = Math.max(0, Math.abs(raw) - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  return Math.sign(raw) * Math.min(1, amount) ** STICK_CURVE;
}

function readPresses(pressed: (button: number) => boolean, held: Presses, source: InputSource): void {
  for (const name of Object.keys(PRESSES) as Array<keyof Presses>) {
    const isDown = pressed(PRESSES[name]);
    const isNew = isDown && !held[name];
    held[name] = isDown;
    if (!isNew) continue;
    if (name === 'up' || name === 'down') source.shift = name === 'up' ? 1 : -1;
    else source[name] = true;
  }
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
  const held: Presses = { up: false, down: false, camera: false, menu: false, map: false };
  let resetHeld = 0;
  return {
    source,
    lookStick,
    update(dt) {
      const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
      if (!pad) {
        Object.assign(source, IDLE);
        Object.assign(lookStick, CENTERED);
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
      source.horn = pressed(BUTTON.leftStick);
      source.action = pressed(BUTTON.x);
      lookStick.x = shapeStick(pad.axes[2] ?? 0);
      lookStick.y = shapeStick(pad.axes[3] ?? 0);
      readPresses(pressed, held, source);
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
