import { useEffect, useState } from 'preact/hooks';
import { openSound } from '../../audio/soundBus';
import { changeSettings, lastDrive, settings } from '../../game/saveGame';
import { worldClock } from '../../game/worldClock';
import { requestTilt } from '../../input/touch/tilt';
import { formatHours } from '../../platform/clockWib';
import { atmosphereAt, toCssColor } from '../../render/sky/atmosphere';
import buttons from '../components/Button.module.css';
import { Digits } from '../components/Digits';
import { UpdateNotice } from '../components/UpdateNotice';
import { cityStatus, panel, playing } from '../gameState';
import styles from './TitleScreen.module.css';

const CLOCK_REFRESH_MS = 1000;

function useHours(): number {
  const [hours, setHours] = useState(() => worldClock.hours());
  useEffect(() => {
    const show = () => setHours(worldClock.hours());
    show();
    const timer = setInterval(show, CLOCK_REFRESH_MS);
    return () => clearInterval(timer);
  }, [settings.value.time]);
  return hours;
}

/** Langit polos sebelum kotanya siap. */
function skyAt(hours: number) {
  const { skyTop, skyBottom } = atmosphereAt(hours);
  return { background: `linear-gradient(to bottom, ${toCssColor(skyTop)}, ${toCssColor(skyBottom)} 65%)` };
}

function start(): void {
  playing.value = true;
  openSound();
  if (settings.value.touchLayout !== 'tilt') return;
  // iPhone meminta izin sensor lagi setiap halaman dibuka.
  void requestTilt().then((isAllowed) => {
    if (!isAllowed) changeSettings({ touchLayout: 'buttons' });
  });
}

function StartButton({ onRetry }: { onRetry(): void }) {
  const { state, progress } = cityStatus.value;
  if (state === 'failed')
    return (
      <div class={styles.waiting} role="alert">
        <p>Peta gagal dimuat. Periksa koneksi internet.</p>
        <button type="button" class={buttons.primary} onClick={onRetry}>
          Coba lagi
        </button>
      </div>
    );
  if (playing.value)
    return (
      <div class={styles.waiting} role="status">
        <p>{progress < 1 ? 'Memuat Surabaya' : 'Menyiapkan jalan'}</p>
        <progress max={1} value={progress} aria-label="Memuat peta" />
      </div>
    );
  return (
    <button type="button" class={buttons.primary} onClick={start}>
      {lastDrive() ? 'Lanjut jalan' : 'Mulai jalan'}
    </button>
  );
}

export function TitleScreen({ onRetry }: { onRetry(): void }) {
  const hours = useHours();
  const { state, roadName } = cityStatus.value;
  const open = (next: 'settings' | 'about') => () => {
    panel.value = next;
  };
  return (
    <main class={styles.screen} style={state === 'ready' ? undefined : skyAt(hours)}>
      <UpdateNotice />
      <h1 class={styles.title}>
        <img class={styles.logo} src="/assets/icons/logo.svg" alt="" />
        <span>
          Gaspol
          <br />
          Suroboyo
        </span>
      </h1>
      <div class={styles.actions}>
        <StartButton onRetry={onRetry} />
        <button type="button" class={buttons.plain} onClick={open('settings')}>
          Pengaturan
        </button>
        <button type="button" class={buttons.plain} onClick={open('about')}>
          Tentang
        </button>
        <span class={styles.place}>
          {lastDrive() && roadName && <span>Terakhir di {roadName}</span>}
          <time>
            <Digits text={formatHours(hours)} /> WIB
          </time>
        </span>
      </div>
    </main>
  );
}
