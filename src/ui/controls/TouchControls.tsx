import { settings } from '../../game/saveGame';
import { manualShift } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import type { TouchInput } from '../../input/touch/touchInput';
import { HoldButton } from './HoldButton';
import { SteerPad } from './SteerPad';
import styles from './TouchControls.module.css';
import { WheelPad } from './WheelPad';

/** Untuk tombol yang bekerja sekali saat ditekan. */
const onPress = (act: () => void) => (held: boolean) => {
  if (held) act();
};

function Steering({ touch: { pads, source, tilt } }: { touch: TouchInput }) {
  const layout = settings.value.touchLayout;
  const steer = (amount: number) => {
    pads.steer = amount;
  };
  const changeCamera = onPress(() => {
    source.camera = true;
  });
  const honk = (held: boolean) => {
    pads.horn = held;
  };
  const lookBack = (held: boolean) => {
    pads.behind = held;
  };
  return (
    <div class={styles.left}>
      <div class={styles.row}>
        <HoldButton label="Ganti kamera" class={styles.small} onHold={changeCamera}>
          Kamera
        </HoldButton>
        <HoldButton label="Lihat belakang" class={styles.small} onHold={lookBack}>
          Belakang
        </HoldButton>
        <HoldButton label="Klakson" class={styles.small} onHold={honk}>
          Klakson
        </HoldButton>
        {layout === 'tilt' && (
          <HoldButton
            label="Jadikan posisi HP sekarang lurus"
            class={styles.small}
            onHold={onPress(tilt.calibrate)}
          >
            Luruskan
          </HoldButton>
        )}
      </div>
      {layout === 'buttons' && <SteerPad onSteer={steer} />}
      {layout === 'wheel' && <WheelPad onSteer={steer} />}
    </div>
  );
}

function Pedals({ touch: { pads, source } }: { touch: TouchInput }) {
  const hold = (pad: 'throttle' | 'brake' | 'handbrake') => (held: boolean) => {
    pads[pad] = held;
  };
  const shift = (direction: -1 | 1) =>
    onPress(() => {
      source.shift = direction;
    });
  return (
    <div class={styles.pedals}>
      <div class={styles.row}>
        {manualShift.value && (
          <>
            <HoldButton label="Turun gigi" class={styles.small} onHold={shift(-1)}>
              -
            </HoldButton>
            <HoldButton label="Naik gigi" class={styles.small} onHold={shift(1)}>
              +
            </HoldButton>
          </>
        )}
        <HoldButton label="Rem tangan" class={styles.small} onHold={hold('handbrake')}>
          Rem tangan
        </HoldButton>
      </div>
      <div class={styles.row}>
        <HoldButton label="Rem dan mundur" onHold={hold('brake')}>
          Rem
        </HoldButton>
        <HoldButton label="Gas" class={styles.tall} onHold={hold('throttle')}>
          Gas
        </HoldButton>
      </div>
    </div>
  );
}

export function TouchControls({ touch }: { touch: TouchInput }) {
  if (lastDevice.value !== 'touch') return null;
  const { touchScale, touchMirrored } = settings.value;
  return (
    <div
      class={`${styles.controls} ${touchMirrored ? styles.mirrored : ''}`}
      style={{ '--touch-scale': touchScale }}
    >
      <Steering touch={touch} />
      <Pedals touch={touch} />
    </div>
  );
}
