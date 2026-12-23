import { signal } from '@preact/signals';
import type { DriveSession } from './driveSession';

const REFRESH_S = 1 / 15;
const REVERSING_MS = -0.3;

export const speedKmh = signal(0);
export const gearLabel = signal('D');
export const engineRpm = signal(0);
export const manualShift = signal(false);

let waited = 0;

function gearOf({ spec, state }: DriveSession): string {
  if (state.speed < REVERSING_MS) return 'R';
  return spec.drive.kind === 'geared' ? String(state.gear) : 'D';
}

/** Menyalin keadaan ke HUD 15 kali per detik. */
export function publishTelemetry(session: DriveSession, frameSeconds: number): void {
  waited += frameSeconds;
  if (waited < REFRESH_S) return;
  waited = 0;
  speedKmh.value = Math.round(Math.abs(session.state.speed) * 3.6);
  gearLabel.value = gearOf(session);
  engineRpm.value = Math.round(session.state.rpm / 50) * 50;
  manualShift.value = session.manualShift && session.canShift;
}
