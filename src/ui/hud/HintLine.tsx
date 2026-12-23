import { useEffect } from 'preact/hooks';
import { notice } from '../../game/guide';
import { type Hint, hint } from '../../game/hints';
import { settings } from '../../game/saveGame';
import { lastDevice } from '../../input/driverInput';
import type { InputDevice } from '../../input/inputSource';
import type { TouchLayout } from '../../input/touch/touchInput';
import styles from './Hud.module.css';

const NOTICE_MS = 5000;

const HINTS: Record<InputDevice, Record<Hint, string>> = {
  keyboard: {
    gas: 'Tahan W untuk gas',
    steer: 'A dan D untuk belok',
    brake: 'S untuk rem, tahan untuk mundur',
    camera: 'C untuk ganti kamera',
    map: 'M untuk membuka peta',
  },
  gamepad: {
    gas: 'RT untuk gas',
    steer: 'Stik kiri untuk belok',
    brake: 'LT untuk rem, tahan untuk mundur',
    camera: 'Y untuk ganti kamera',
    map: 'Tombol View untuk membuka peta',
  },
  touch: {
    gas: 'Tahan Gas untuk jalan',
    steer: '',
    brake: 'Rem juga untuk mundur',
    camera: 'Ketuk Kamera untuk ganti pandangan',
    map: 'Ketuk peta kecil untuk membuka peta',
  },
};
const TOUCH_STEER: Record<TouchLayout, string> = {
  buttons: 'Tahan panah untuk belok',
  wheel: 'Putar setir untuk belok',
  tilt: 'Miringkan HP untuk belok',
};

function hintText(current: Hint): string {
  const device = lastDevice.value;
  if (device === 'touch' && current === 'steer') return TOUCH_STEER[settings.value.touchLayout];
  return HINTS[device][current];
}

/** Satu baris di tepi bawah: pesan sesaat, atau petunjuk yang belum dicoba. */
export function HintLine() {
  const message = notice.value;
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      notice.value = '';
    }, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [message]);
  const text = message || (hint.value && hintText(hint.value));
  return (
    <div class={styles.hint} role="status">
      {text && <span class={styles.tag}>{text}</span>}
    </div>
  );
}
