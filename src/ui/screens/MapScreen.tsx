import { useMemo, useState } from 'preact/hooks';
import type { CityGame, Spot } from '../../game/cityGame';
import { destination } from '../../game/guide';
import buttons from '../components/Button.module.css';
import { Panel } from '../components/Panel';
import { formatDistance } from '../formatDistance';
import type { CityDrawing } from '../map/cityDrawing';
import { MapCanvas } from '../map/MapCanvas';
import styles from './MapScreen.module.css';

interface MapScreenProps {
  game: CityGame;
  drawing: CityDrawing;
  onClose(): void;
}

const GROUPS: ReadonlyArray<readonly [Spot['kind'], string]> = [
  ['landmark', 'Landmark'],
  ['fuel', 'SPBU'],
  ['repair', 'Bengkel'],
];

function SpotList({ spots, selected, onSelect }: SpotListProps) {
  return (
    <nav class={styles.list} aria-label="Daftar tujuan">
      {GROUPS.map(([kind, title]) => (
        <section key={kind}>
          <h3>{title}</h3>
          <ul>
            {spots
              .filter((spot) => spot.kind === kind)
              .map((spot) => (
                <li key={spot.id}>
                  <button type="button" aria-pressed={spot === selected} onClick={() => onSelect(spot)}>
                    {spot.name}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

interface SpotListProps {
  spots: readonly Spot[];
  selected: Spot | null;
  onSelect(spot: Spot): void;
}

const MapCredit = () => (
  <a class={styles.credit} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
    © kontributor OpenStreetMap
  </a>
);

/** Peta seluruh kota: pilih tujuan, lihat rutenya, lalu ikuti atau langsung pindah. */
export function MapScreen({ game, drawing, onClose }: MapScreenProps) {
  const { guide, spots, drive } = game;
  const [selected, setSelected] = useState<Spot | null>(null);
  const [message, setMessage] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const plan = useMemo(() => selected && guide.plan(drive.session.visual, selected), [selected]);
  const select = (spot: Spot) => {
    setSelected(spot);
    setMessage('');
  };
  const follow = () => {
    if (!selected) return;
    guide.follow(drive.session.visual, selected);
    onClose();
  };
  const travel = async () => {
    if (!selected) return;
    setIsMoving(true);
    const hasMoved = await game.travel(selected);
    setIsMoving(false);
    if (!hasMoved) {
      setMessage('Peta di sana gagal dimuat. Periksa koneksi internet.');
      return;
    }
    if (destination.value?.name === selected.name) guide.clear();
    onClose();
  };
  const stop = () => {
    guide.clear();
    setSelected(null);
  };
  const summary = plan ? `${selected?.name}, ${formatDistance(plan.lengthM)}` : 'Pilih tujuan di daftar';
  return (
    <Panel title="Peta" shape="full" closeLabel="Tutup" closeKey="KeyM" onClose={onClose}>
      <div class={styles.body}>
        <div class={styles.side}>
          <SpotList spots={spots} selected={selected} onSelect={select} />
          <div class={styles.actions}>
            <p role="status">{message || summary}</p>
            <button type="button" class={buttons.primary} disabled={!plan || isMoving} onClick={follow}>
              Tunjukkan arah
            </button>
            <button type="button" class={buttons.plain} disabled={!selected || isMoving} onClick={travel}>
              {isMoving ? 'Memuat' : 'Pindah ke sini'}
            </button>
            {destination.value && (
              <button type="button" class={buttons.plain} onClick={stop}>
                Hapus rute
              </button>
            )}
          </div>
        </div>
        <div class={styles.map}>
          <MapCanvas
            game={game}
            drawing={drawing}
            selected={selected}
            route={plan?.points ?? guide.route?.points ?? null}
            onSelect={select}
          />
          <MapCredit />
        </div>
      </div>
    </Panel>
  );
}
