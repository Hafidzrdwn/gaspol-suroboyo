import { signal } from '@preact/signals';
import type { CameraMode } from '../render/camera/cameraModes';
import type { Reading } from '../render/cockpit/instrumentPanel';
import type { DriveSession } from './driveSession';

const REFRESH_S = 1 / 15;
const REVERSING_MS = -0.3;

export const speedKmh = signal(0);
export const gearLabel = signal('D');
export const engineRpm = signal(0);
export const manualShift = signal(false);
export const cameraMode = signal<CameraMode>('chase');

let waited = 0;

function gearOf({ spec, state }: DriveSession): string {
  if (state.speed < REVERSING_MS) return 'R';
  return spec.drive.kind === 'geared' ? String(state.gear) : 'D';
}

export const emptyReading = (): Reading => ({ speedKmh: 0, gear: 'D', energy: 1, rpmShare: 0 });

/** Angka untuk panel instrumen, ditulis ke objek yang sama tiap frame. */
export function readInstruments(session: DriveSession, out: Reading): void {
  const { state, spec } = session;
  out.speedKmh = Math.round(Math.abs(state.speed) * 3.6);
  out.gear = gearOf(session);
  out.energy = state.energy;
  out.rpmShare = state.rpm / spec.redlineRpm;
}

/** Menyalin keadaan ke HUD 15 kali per detik. */
export function publishTelemetry(
  session: DriveSession,
  reading: Reading,
  mode: CameraMode,
  dt: number,
): void {
  waited += dt;
  if (waited < REFRESH_S) return;
  waited = 0;
  speedKmh.value = reading.speedKmh;
  gearLabel.value = reading.gear;
  engineRpm.value = Math.round(session.state.rpm / 50) * 50;
  manualShift.value = session.manualShift && session.canShift;
  cameraMode.value = mode;
}
