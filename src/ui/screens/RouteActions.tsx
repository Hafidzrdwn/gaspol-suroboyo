import { useEffect, useState } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { destination } from '../../game/guide';
import { doorOf, type Goal } from '../../world/placeSearch';
import buttons from '../components/Button.module.css';
import { formatDistance } from '../formatDistance';
import styles from './MapScreen.module.css';

interface ActionProps {
  game: CityGame;
  selected: Goal | null;
  /** Panjang rutenya, `null` kalau tidak ada jalan ke sana. */
  lengthM: number | null;
  onClear(): void;
  onClose(): void;
}

function summaryOf(selected: Goal | null, lengthM: number | null): string {
  if (!selected) return 'Pilih tujuan di daftar atau di peta';
  return lengthM === null
    ? `Tidak ada rute ke ${selected.name}`
    : `${selected.name}, ${formatDistance(lengthM)}`;
}

/** Yang bisa dilakukan dengan tujuan terpilih. */
export function RouteActions({ game, selected, lengthM, onClear, onClose }: ActionProps) {
  const { guide, drive } = game;
  const [message, setMessage] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  useEffect(() => setMessage(''), [selected]);
  const follow = () => {
    if (!selected) return;
    guide.follow(drive.session.visual, doorOf(selected));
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
    onClear();
  };
  return (
    <div class={styles.actions}>
      <p role="status">{message || summaryOf(selected, lengthM)}</p>
      <button
        type="button"
        class={buttons.primary}
        data-follow
        disabled={lengthM === null || isMoving}
        onClick={follow}
      >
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
  );
}
