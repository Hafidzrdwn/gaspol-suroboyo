import { cameraMode, engineRpm, gearLabel, manualShift, speedKmh } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import styles from './DriveHud.module.css';

export function DriveHud() {
  const onTouch = lastDevice.value === 'touch';
  // Panel kokpit sudah menampilkan angka yang sama, tapi terlalu kecil di layar HP.
  if (cameraMode.value === 'rider' && !onTouch) return null;
  const place = onTouch ? styles.top : styles.corner;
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
