import { useRegisterSW } from 'virtual:pwa-register/preact';
import styles from './UpdateNotice.module.css';

export function UpdateNotice() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;

  return (
    <div class={styles.notice} role="status">
      <span>Versi baru tersedia</span>
      <button type="button" class={styles.update} onClick={() => updateServiceWorker()}>
        Perbarui
      </button>
    </div>
  );
}
