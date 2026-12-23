import { engineRpm, gearLabel, manualShift, speedKmh } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import styles from './DriveHud.module.css';

export function DriveHud() {
  const place = lastDevice.value === 'touch' ? styles.top : styles.corner;
  return (
    <div class={`${styles.hud} ${place}`}>
      <span class={styles.speed}>{speedKmh}</span>
      <span class={styles.side}>
        <span>km/jam</span>
        <span class={styles.gear}>
          {gearLabel}
          {manualShift.value && ' manual'}
        </span>
        <span>{engineRpm} rpm</span>
      </span>
    </div>
  );
}
