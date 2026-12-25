import { createSource, easeSteer, type InputSource } from './inputSource';

const KEYS = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
  behind: ['KeyB'],
  horn: ['KeyH'],
  action: ['KeyF'],
} as const;
const HELD: ReadonlySet<string> = new Set(Object.values(KEYS).flat());

export interface KeyboardInput {
  source: InputSource;
  /** Dimatikan selama menu terbuka, supaya panah dan spasi dipakai menu. */
  enabled: boolean;
  update(dt: number): void;
  dispose(): void;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

export function createKeyboard(): KeyboardInput {
  const source = createSource('keyboard');
  const down = new Set<string>();
  const isDown = (codes: readonly string[]) => codes.some((code) => down.has(code));
  const onDown = (event: KeyboardEvent) => {
    if (!input.enabled || isTyping(event.target) || event.ctrlKey || event.metaKey) return;
    if (HELD.has(event.code)) {
      down.add(event.code);
      event.preventDefault();
    }
    if (event.repeat) return;
    if (event.code === 'KeyE') source.shift = 1;
    if (event.code === 'KeyQ') source.shift = -1;
    if (event.code === 'KeyR') source.reset = true;
    if (event.code === 'KeyC') source.camera = true;
    if (event.code === 'Escape') source.menu = true;
    if (event.code === 'KeyM') source.map = true;
  };
  const onUp = (event: KeyboardEvent) => down.delete(event.code);
  const release = () => down.clear();
  addEventListener('keydown', onDown);
  addEventListener('keyup', onUp);
  addEventListener('blur', release);
  const input: KeyboardInput = {
    source,
    enabled: true,
    update(dt) {
      if (!input.enabled) release();
      const direction = Number(isDown(KEYS.right)) - Number(isDown(KEYS.left));
      source.steer = easeSteer(source.steer, direction, dt);
      source.throttle = Number(isDown(KEYS.throttle));
      source.brake = Number(isDown(KEYS.brake));
      source.handbrake = isDown(KEYS.handbrake);
      source.behind = isDown(KEYS.behind);
      source.horn = isDown(KEYS.horn);
      source.action = isDown(KEYS.action);
      source.active = down.size > 0;
    },
    dispose() {
      removeEventListener('keydown', onDown);
      removeEventListener('keyup', onUp);
      removeEventListener('blur', release);
    },
  };
  return input;
}
