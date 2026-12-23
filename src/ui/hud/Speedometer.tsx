import {
  cameraMode,
  energyShare,
  engineRpm,
  gearLabel,
  manualShift,
  speedKmh,
  wear,
} from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import { Digits } from '../components/Digits';
import styles from './Speedometer.module.css';

const LOW_ENERGY = 0.2;
const SPEED_DIGITS = 3;

export function Speedometer() {
  // Panel kokpit sudah menampilkan angka yang sama, tapi terlalu kecil di layar HP.
  if (cameraMode.value === 'rider' && lastDevice.value !== 'touch') return null;
  const energy = energyShare.value;
  return (
    <div class={styles.meter}>
      {wear.value && <span class={styles.wear}>{wear}</span>}
      <div class={styles.reading}>
        <span class={styles.speed}>
          <Digits text={String(speedKmh.value).padStart(SPEED_DIGITS)} />
        </span>
        <span>km/jam</span>
        {manualShift.value && (
          <>
            <span class={styles.gear}>{gearLabel}</span>
            <span class={styles.rpm}>{engineRpm} rpm</span>
          </>
        )}
      </div>
      <div class={styles.fuel}>
        <span class={styles.fuelName}>bensin</span>
        <span class={styles.track}>
          <span
            class={`${styles.level} ${energy < LOW_ENERGY ? styles.low : ''}`}
            style={{ width: `${energy * 100}%` }}
          />
        </span>
      </div>
    </div>
  );
}
