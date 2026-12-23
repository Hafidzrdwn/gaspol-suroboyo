import { clamp, lag } from '../sim/math';

export interface LookState {
  yaw: number;
  pitch: number;
  behind: boolean;
}

export interface LookInput {
  state: LookState;
  /** Stik kanan -1 sampai 1, atau nol kalau tidak dipakai. */
  update(stick: { x: number; y: number }, dt: number): void;
  dispose(): void;
}

const DRAG_RAD_PER_WIDTH = 3.6;
const STICK_YAW_RAD = 2.4;
const STICK_PITCH_RAD = 0.6;
const STICK_RESPONSE_S = 0.09;
const YAW_LIMIT_RAD = 3;
const PITCH_LIMIT_RAD = { down: -0.7, up: 0.6 } as const;
const RECENTER_DELAY_S = 1.2;
const RECENTER_RESPONSE_S = 0.16;

function recenter(state: LookState, dt: number): void {
  state.yaw = lag(state.yaw, 0, dt, RECENTER_RESPONSE_S);
  state.pitch = lag(state.pitch, 0, dt, RECENTER_RESPONSE_S);
}

/** Seret mouse atau area kosong layar. Hanya satu penunjuk yang dihitung. */
export function createLook(surface: HTMLElement): LookInput {
  const state: LookState = { yaw: 0, pitch: 0, behind: false };
  let pointer: number | null = null;
  let idle = 0;
  const last = { x: 0, y: 0 };
  const turn = (yaw: number, pitch: number) => {
    state.yaw = clamp(yaw, -YAW_LIMIT_RAD, YAW_LIMIT_RAD);
    state.pitch = clamp(pitch, PITCH_LIMIT_RAD.down, PITCH_LIMIT_RAD.up);
    idle = 0;
  };
  const onDown = (event: PointerEvent) => {
    if (pointer !== null) return;
    pointer = event.pointerId;
    surface.setPointerCapture(pointer);
    Object.assign(last, { x: event.clientX, y: event.clientY });
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    const scale = DRAG_RAD_PER_WIDTH / Math.max(1, surface.clientWidth);
    turn(state.yaw - (event.clientX - last.x) * scale, state.pitch - (event.clientY - last.y) * scale);
    Object.assign(last, { x: event.clientX, y: event.clientY });
  };
  const onEnd = (event: PointerEvent) => {
    if (event.pointerId === pointer) pointer = null;
  };
  const listeners = [
    ['pointerdown', onDown],
    ['pointermove', onMove],
    ['pointerup', onEnd],
    ['pointercancel', onEnd],
    ['lostpointercapture', onEnd],
  ] as const;
  for (const [name, listener] of listeners) surface.addEventListener(name, listener);
  return {
    state,
    update({ x, y }, dt) {
      if (x !== 0 || y !== 0) {
        const pitch = lag(state.pitch, -y * STICK_PITCH_RAD, dt, STICK_RESPONSE_S);
        turn(lag(state.yaw, -x * STICK_YAW_RAD, dt, STICK_RESPONSE_S), pitch);
        return;
      }
      idle = pointer === null ? idle + dt : 0;
      if (idle < RECENTER_DELAY_S) return;
      recenter(state, dt);
    },
    dispose() {
      for (const [name, listener] of listeners) surface.removeEventListener(name, listener);
    },
  };
}
