import { useState } from 'preact/hooks';
import { changeSettings, eraseAll, settings } from '../../game/saveGame';
import type { FpsMode, QualityMode } from '../../game/tierPicker';
import type { TimeChoice } from '../../game/worldClock';
import { lastDevice } from '../../input/driverInput';
import type { HeatMode, PlaceNames, Shifting, TrafficAmount } from '../../platform/saveSchema';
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
const HEATS: Record<HeatMode, string> = { off: 'Mati', look: 'Tampilan saja', feel: 'Terasa' };
const TRAFFIC: Record<TrafficAmount, string> = { off: 'Mati', quiet: 'Sepi', busy: 'Ramai' };
const PLACE_NAMES: Record<PlaceNames, string> = { off: 'Mati', important: 'Yang penting', all: 'Semua' };
const QUALITIES: Record<QualityMode, string> = {
  auto: 'Otomatis',
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  ultra: 'Ultra',
};
const FPS: Record<FpsMode, string> = { auto: 'Otomatis', 30: '30', 60: '60' };

function DrivingSettings() {
  const { shifting, cameraShake, vibration, wearAndFuel, traffic } = settings.value;
  const device = lastDevice.value;
  const chooseShifting = (choice: Shifting) =>
    changeSettings({ shifting: { ...shifting, car: { ...shifting.car, [device]: choice } } });
  return (
    <section class={styles.group}>
      <h3>Berkendara</h3>
      <Choice
        label="Lalu lintas"
        value={traffic}
        options={TRAFFIC}
        onChange={(next) => changeSettings({ traffic: next })}
      />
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

function GraphicsSettings() {
  // Mengganti pilihan menghapus hasil lama, jadi Otomatis mencari ulang.
  const { quality, fps, detected } = settings.value;
  return (
    <section class={styles.group}>
      <h3>Grafis</h3>
      <Choice
        label="Kualitas"
        value={quality}
        options={QUALITIES}
        onChange={(next) => changeSettings({ quality: next, detected: null })}
      />
      {quality === 'auto' && (
        <p>
          {detected
            ? `Otomatis (${QUALITIES[detected.tier]}, ${detected.fps} FPS)`
            : 'Kualitas dicari di layar judul dalam beberapa detik.'}
        </p>
      )}
      <Choice
        label="FPS"
        value={fps}
        options={FPS}
        onChange={(next) => changeSettings({ fps: next, detected: null })}
      />
    </section>
  );
}

export function SettingsScreen() {
  const { time, heat, placeNames } = settings.value;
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
        <Choice
          label="Panas dan gerah"
          value={heat}
          options={HEATS}
          onChange={(next) => changeSettings({ heat: next })}
        />
        <Choice
          label="Nama tempat"
          value={placeNames}
          options={PLACE_NAMES}
          onChange={(next) => changeSettings({ placeNames: next })}
        />
      </section>
      <GraphicsSettings />
      <DataSettings />
    </Panel>
  );
}
