import { roadSign } from '../../game/roadSign';
import styles from './RoadSign.module.css';

/** Papan nama jalan. Kunci berbeda memasang papan baru, jadi balikannya terulang. */
export function RoadSign() {
  const name = roadSign.value;
  if (!name) return null;
  return (
    <div class={styles.place}>
      <div key={name} class={styles.sign}>
        {name}
      </div>
    </div>
  );
}
