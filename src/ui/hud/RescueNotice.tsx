import { isUnderwater, type Rescue, rescue } from '../../game/telemetry';
import styles from './RescueNotice.module.css';

const WORDS: Record<Rescue, { title: string; body: string }> = {
  vehicle: { title: 'Tercebur di Kalimas', body: 'Kendaraanmu diangkat ke tepi jalan terdekat.' },
  rider: { title: 'Terlempar ke Kalimas', body: 'Kamu ditolong naik. Motormu tetap di jalan.' },
};

/** Air keruh di depan mata, lalu layar singkat selama diangkat dari sungai. */
export function RescueNotice() {
  const saved = rescue.value;
  return (
    <>
      <div class={styles.water} data-shown={isUnderwater} />
      <div class={styles.cover} data-shown={saved !== null} role="status">
        {saved && (
          <div class={styles.words}>
            <p class={styles.title}>{WORDS[saved].title}</p>
            <p>{WORDS[saved].body}</p>
          </div>
        )}
      </div>
    </>
  );
}
