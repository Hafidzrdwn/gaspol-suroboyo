import { useState } from 'preact/hooks';
import type { QualityMode } from '../../game/graphics';
import { changeSettings, eraseAll, settings } from '../../game/saveGame';
import type { TimeChoice } from '../../game/worldClock';
import { lastDevice } from '../../input/driverInput';
import type { Shifting } from '../../platform/saveSchema';
import buttons from '../components/Button.module.css';
import { Choice, Toggle } from '../components/Choice';
import { Panel } from '../components/Panel';
import { closePanel } from '../gameState';
import { ControlSettings } from './ControlSettings';
import styles from './Sheet.module.css';

const SHIFTING: Record<Shifting, string> = { auto: 'Otomatis', manual: 'Manual' };
const TIMES: Record<TimeChoice, string> = {
  auto: 'Ikut jam WIB',
  subuh: 'Subuh',
  siang: 'Siang',
  sore: 'Sore',
  malam: 'Malam',
};
const QUALITIES: Record<QualityMode, string> = {
  auto: 'Otomatis',
  low: 'Hemat',
  medium: 'Sedang',
  high: 'Tinggi',
};

function DrivingSettings() {
  const { shifting, cameraShake, vibration, wearAndFuel } = settings.value;
  const device = lastDevice.value;
  const chooseShifting = (choice: Shifting) =>
    changeSettings({ shifting: { ...shifting, car: { ...shifting.car, [device]: choice } } });
  return (
    <section class={styles.group}>
      <h3>Berkendara</h3>
      <Choice label="Gigi mobil" value={shifting.car[device]} options={SHIFTING} onChange={chooseShifting} />
      <Toggle
        label="Bensin dan kerusakan"
        checked={wearAndFuel}
        onChange={(checked) => changeSettings({ wearAndFuel: checked })}
      />
      <Toggle
        label="Guncangan kamera"
        checked={cameraShake}
        onChange={(checked) => changeSettings({ cameraShake: checked })}
      />
      <Toggle
        label="Getaran HP dan gamepad"
        checked={vibration}
        onChange={(checked) => changeSettings({ vibration: checked })}
      />
    </section>
  );
}

function DataSettings() {
  const [isAsking, setIsAsking] = useState(false);
  const erase = () => {
    eraseAll();
    location.reload();
  };
  return (
    <section class={styles.group}>
      <h3>Data</h3>
      {isAsking ? (
        <>
          <p>Posisi, kendaraan, dan semua pengaturan akan hilang.</p>
          <div class={styles.row}>
            <button type="button" class={buttons.danger} onClick={erase}>
              Hapus semuanya
            </button>
            <button type="button" class={buttons.plain} onClick={() => setIsAsking(false)}>
              Batal
            </button>
          </div>
        </>
      ) : (
        <div class={styles.row}>
          <button type="button" class={buttons.plain} onClick={() => setIsAsking(true)}>
            Hapus data permainan
          </button>
        </div>
      )}
    </section>
  );
}

export function SettingsScreen() {
  const { time, quality } = settings.value;
  return (
    <Panel title="Pengaturan" onClose={closePanel}>
      <DrivingSettings />
      <ControlSettings />
      <section class={styles.group}>
        <h3>Suasana</h3>
        <Choice
          label="Jam"
          value={time}
          options={TIMES}
          onChange={(next) => changeSettings({ time: next })}
        />
      </section>
      <section class={styles.group}>
        <h3>Grafis</h3>
        <Choice
          label="Kualitas"
          value={quality}
          options={QUALITIES}
          onChange={(next) => changeSettings({ quality: next })}
        />
      </section>
      <DataSettings />
    </Panel>
  );
}
