import { createSource, easeSteer, type InputSource } from '../inputSource';
import { createTilt, type TiltSensor } from './tilt';

export type TouchLayout = 'buttons' | 'wheel' | 'tilt';

/** Tombol di layar menulis ke sini, lalu dibaca sekali per frame. */
export interface TouchPads {
  /** -1 sampai 1. Tombol hanya memakai ujungnya, setir memakai semuanya. */
  steer: number;
  throttle: boolean;
  brake: boolean;
  handbrake: boolean;
  behind: boolean;
  horn: boolean;
  /** Tombol layanan di HUD, bisa juga diklik dengan mouse. */
  action: boolean;
}

export const idlePads = (): TouchPads => ({
  steer: 0,
  throttle: false,
  brake: false,
  handbrake: false,
  behind: false,
  horn: false,
  action: false,
});

export interface TouchInput {
  source: InputSource;
  pads: TouchPads;
  layout: TouchLayout;
  tilt: TiltSensor;
  update(dt: number): void;
}

export function createTouch(): TouchInput {
  const source = createSource('touch');
  const pads = idlePads();
  const tilt = createTilt();
  const input: TouchInput = {
    source,
    pads,
    layout: 'buttons',
    tilt,
    update(dt) {
      if (input.layout === 'buttons') source.steer = easeSteer(source.steer, pads.steer, dt);
      else source.steer = input.layout === 'tilt' ? tilt.steer : pads.steer;
      source.throttle = Number(pads.throttle);
      source.brake = Number(pads.brake);
      source.handbrake = pads.handbrake;
      source.behind = pads.behind;
      source.horn = pads.horn;
      source.action = pads.action;
      source.active = pads.steer !== 0 || pads.throttle || pads.brake || pads.handbrake || pads.behind;
    },
  };
  return input;
}
