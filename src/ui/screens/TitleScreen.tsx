import { useEffect, useState } from 'preact/hooks';
import { formatHours, wibHours } from '../../platform/clockWib';
import { atmosphereAt, luminance, toCssColor } from '../../render/sky/atmosphere';
import { UpdateNotice } from '../components/UpdateNotice';
import styles from './TitleScreen.module.css';

const CLOCK_REFRESH_MS = 1000;
// Di atas terang ini, teks gelap lebih kontras daripada teks putih.
const DARK_TEXT_LUMINANCE = 0.21;

function useWibHours(): number {
  const [hours, setHours] = useState(() => wibHours(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setHours(wibHours(new Date())), CLOCK_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  return hours;
}

export function TitleScreen({ onStart }: { onStart(): void }) {
  const hours = useWibHours();
  const { skyTop, skyBottom } = atmosphereAt(hours);
  const screenStyle = {
    background: `linear-gradient(to bottom, ${toCssColor(skyTop)}, ${toCssColor(skyBottom)} 65%)`,
    color: luminance(skyBottom) > DARK_TEXT_LUMINANCE ? 'var(--ink)' : 'var(--sign-text)',
  };

  return (
    <main class={styles.screen} style={screenStyle}>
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
        <button type="button" class={styles.start} onClick={onStart}>
          Mulai jalan
        </button>
        <button type="button" class={styles.link}>
          Pengaturan
        </button>
        <button type="button" class={styles.link}>
          Tentang
        </button>
        <time class={styles.clock}>{formatHours(hours)} WIB</time>
      </div>
    </main>
  );
}
