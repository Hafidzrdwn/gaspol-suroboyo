import { useEffect } from 'preact/hooks';
import { offer, serviceProgress } from '../../game/roadHelp';
import { lastDevice } from '../../input/driverInput';
import type { InputDevice } from '../../input/inputSource';
import type { TouchPads } from '../../input/touch/touchInput';
import type { Service } from '../../sim/services';
import { HoldButton } from '../controls/HoldButton';
import styles from './ServicePrompt.module.css';

const LABELS: Record<Service, { ready: string; running: string }> = {
  pump: { ready: 'Tahan untuk isi bensin', running: 'Mengisi bensin' },
  repair: { ready: 'Perbaiki kendaraan', running: 'Memperbaiki, tunggu di sini' },
  tow: { ready: 'Panggil derek', running: 'Menuju bengkel terdekat' },
  roadside: { ready: 'Panggil bensin eceran', running: 'Bensin di jalan, tunggu di sini' },
};
const KEY: Record<InputDevice, string> = { keyboard: 'F', gamepad: 'X', touch: '' };

function ServiceButton({ service, pads }: { service: Service; pads: TouchPads }) {
  const progress = serviceProgress.value;
  const key = KEY[lastDevice.value];
  const label = LABELS[service][progress === null ? 'ready' : 'running'];
  const hold = (held: boolean) => {
    pads.action = held;
  };
  // Tombol bisa hilang selagi ditahan, jadi pegangannya dilepas di sini.
  useEffect(() => () => hold(false), []);
  return (
    <div class={styles.prompt}>
      <HoldButton label={label} class={styles.action} onHold={hold}>
        <span class={styles.text}>
          {key && progress === null && <kbd class={styles.key}>{key}</kbd>}
          {label}
        </span>
        {progress !== null && (
          <span class={styles.track}>
            <span class={styles.level} style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </HoldButton>
    </div>
  );
}

/** Muncul saat kendaraan berhenti dan ada bantuan yang bisa dipakai. */
export function ServicePrompt({ pads }: { pads: TouchPads }) {
  const service = offer.value;
  return service && <ServiceButton service={service} pads={pads} />;
}
