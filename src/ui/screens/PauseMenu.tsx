import buttons from '../components/Button.module.css';
import { Panel } from '../components/Panel';
import { closePanel, panel, playing } from '../gameState';
import styles from './Sheet.module.css';

const quit = () => {
  playing.value = false;
  panel.value = null;
};

export function PauseMenu({ onRecover }: { onRecover(): void }) {
  const recover = () => {
    onRecover();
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
