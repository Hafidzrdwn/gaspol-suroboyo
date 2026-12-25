import { useState } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { VEHICLES } from '../../game/vehicles';
import buttons from '../components/Button.module.css';
import { Choice } from '../components/Choice';
import { Panel } from '../components/Panel';
import { closePanel, panel, playing } from '../gameState';
import styles from './Sheet.module.css';

const VEHICLE_NAMES = Object.fromEntries(VEHICLES.map(({ spec, name }) => [spec.id, name]));

const quit = () => {
  playing.value = false;
  panel.value = null;
};

/** Pilihan sederhana sampai garasi jadi. */
function VehicleChoice({ game }: { game: CityGame }) {
  const [current, setCurrent] = useState(game.drive.vehicle.spec.id);
  const choose = (id: string) => {
    game.changeVehicle(VEHICLES.find(({ spec }) => spec.id === id)!);
    setCurrent(id);
  };
  return <Choice label="Kendaraan" value={current} options={VEHICLE_NAMES} onChange={choose} />;
}

export function PauseMenu({ game }: { game: CityGame }) {
  const recover = () => {
    game.drive.recover();
    closePanel();
  };
  const open = (next: 'map' | 'settings' | 'about') => () => {
    panel.value = next;
  };
  return (
    <Panel title="Jeda" closeLabel="Tutup" onClose={closePanel}>
      <div class={styles.stack}>
        <button type="button" class={buttons.primary} onClick={closePanel}>
          Lanjut jalan
        </button>
        <VehicleChoice game={game} />
        <button type="button" class={buttons.plain} onClick={open('map')}>
          Peta
        </button>
        <button type="button" class={buttons.plain} onClick={recover}>
          Kembali ke jalan terdekat
        </button>
        <button type="button" class={buttons.plain} onClick={open('settings')}>
          Pengaturan
        </button>
        <button type="button" class={buttons.plain} onClick={open('about')}>
          Tentang
        </button>
        <button type="button" class={buttons.plain} onClick={quit}>
          Ke layar judul
        </button>
      </div>
    </Panel>
  );
}
