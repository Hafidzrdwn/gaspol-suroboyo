import { createSource, easeSteer, type InputSource } from '../inputSource';

/** Tombol di layar menulis ke sini, lalu dibaca sekali per frame. */
export interface TouchPads {
  steer: -1 | 0 | 1;
  throttle: boolean;
  brake: boolean;
  handbrake: boolean;
  behind: boolean;
}

export interface TouchInput {
  source: InputSource;
  pads: TouchPads;
  update(dt: number): void;
}

export function createTouch(): TouchInput {
  const source = createSource('touch');
  const pads: TouchPads = { steer: 0, throttle: false, brake: false, handbrake: false, behind: false };
  return {
    source,
    pads,
    update(dt) {
      source.steer = easeSteer(source.steer, pads.steer, dt);
      source.throttle = Number(pads.throttle);
      source.brake = Number(pads.brake);
      source.handbrake = pads.handbrake;
      source.behind = pads.behind;
      source.active = pads.steer !== 0 || pads.throttle || pads.brake || pads.handbrake || pads.behind;
    },
  };
}
