import { clamp } from '../../sim/math';

const FULL_STEER_RAD = 0.45;
const DEADZONE_RAD = 0.035;
const RAD = Math.PI / 180;

interface PermissionGate {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** iPhone hanya memberi izin sensor kalau dipanggil langsung dari ketukan. */
export async function requestTilt(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const { requestPermission } = DeviceOrientationEvent as PermissionGate;
  if (!requestPermission) return true;
  return requestPermission.call(DeviceOrientationEvent).then(
    (answer) => answer === 'granted',
    () => false,
  );
}

/** Kemiringan layar seperti setir, positif ke kanan. Berlaku untuk HP tegak maupun rebah. */
function rollOf({ beta, gamma }: DeviceOrientationEvent): number {
  const [front, side] = [(beta ?? 0) * RAD, (gamma ?? 0) * RAD];
  const turn = (screen.orientation?.angle ?? 0) * RAD;
  // Arah atas dunia, dibaca pada sumbu kanan layar.
  const upOnRight = -Math.cos(front) * Math.sin(side) * Math.cos(turn) - Math.sin(front) * Math.sin(turn);
  return Math.asin(clamp(-upOnRight, -1, 1));
}

export interface TiltSensor {
  /** -1 sampai 1. */
  steer: number;
  /** Menjadikan posisi HP sekarang sebagai lurus. */
  calibrate(): void;
  dispose(): void;
}

export function createTilt(): TiltSensor {
  let roll = 0;
  let straight = 0;
  const onTurn = (event: DeviceOrientationEvent) => {
    roll = rollOf(event);
    const turned = roll - straight;
    const used = Math.sign(turned) * Math.max(0, Math.abs(turned) - DEADZONE_RAD);
    sensor.steer = clamp(used / FULL_STEER_RAD, -1, 1);
  };
  const sensor: TiltSensor = {
    steer: 0,
    calibrate() {
      straight = roll;
      sensor.steer = 0;
    },
    dispose: () => removeEventListener('deviceorientation', onTurn),
  };
  addEventListener('deviceorientation', onTurn);
  return sensor;
}
