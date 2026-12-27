import { signal } from '@preact/signals';
import { formatHours } from '../platform/clockWib';
import type { CameraMode } from '../render/camera/cameraModes';
import type { Reading } from '../render/cockpit/instrumentPanel';
import type { DriveSession } from './driveSession';
import type { Rescue } from './riverFall';
import { worldClock } from './worldClock';

const REFRESH_S = 1 / 15;
const REVERSING_MS = -0.3;
/** Kondisi baru ditampilkan kalau ada yang di bawah ini. */
const WORN = 0.7;

export const speedKmh = signal(0);
export const gearLabel = signal('D');
export const engineRpm = signal(0);
export const manualShift = signal(false);
export const cameraMode = signal<CameraMode>('chase');
export const energyShare = signal(1);
export const clockText = signal('');
/** Suhu udara dalam derajat, dibulatkan. */
export const temperature = signal(0);
/** Misalnya "Mesin 62%, ban 50%". Kosong kalau semua masih baik. */
export const wear = signal('');
/** Pengendara sedang tergeletak. */
export const isDown = signal(false);
/** Kamera di bawah permukaan sungai. */
export const isUnderwater = signal(false);
/** Yang sedang diangkat dari sungai, atau `null`. */
export const rescue = signal<Rescue | null>(null);

export type { Rescue };

/** Layar penyelamatan mulai terang lagi sebelum pemain memegang kendali. */
const RESCUE_ENDS_S = 0.4;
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

function describeWear({ engine, tires, body }: DriveSession['state']['condition']): string {
  if (Math.min(engine, tires, body) >= WORN) return '';
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  return `Mesin ${percent(engine)}, ban ${percent(tires)}, bodi ${percent(body)}`;
}

/** Menyalin keadaan ke HUD 15 kali per detik. */
export function publishTelemetry(
  session: DriveSession,
  reading: Reading,
  seen: { mode: CameraMode; isUnderwater: boolean },
  dt: number,
): void {
  waited += dt;
  if (waited < REFRESH_S) return;
  waited = 0;
  speedKmh.value = reading.speedKmh;
  gearLabel.value = reading.gear;
  engineRpm.value = Math.round(session.state.rpm / 50) * 50;
  manualShift.value = session.manualShift && session.canShift;
  cameraMode.value = seen.mode;
  energyShare.value = Math.round(reading.energy * 100) / 100;
  clockText.value = formatHours(worldClock.hours());
  temperature.value = Math.round(worldClock.temperatureC());
  isDown.value = session.isDown;
  isUnderwater.value = seen.isUnderwater;
  rescue.value = session.river.rescueS > RESCUE_ENDS_S ? session.river.rescued : null;
  wear.value = describeWear(session.state.condition);
}
