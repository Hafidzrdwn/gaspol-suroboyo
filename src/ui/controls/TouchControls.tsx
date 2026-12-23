import { manualShift } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import type { TouchInput } from '../../input/touch/touchInput';
import { HoldButton } from './HoldButton';
import { SteerPad } from './SteerPad';
import styles from './TouchControls.module.css';

export function TouchControls({ touch: { pads, source } }: { touch: TouchInput }) {
  if (lastDevice.value !== 'touch') return null;
  const shift = (direction: -1 | 1) => (held: boolean) => {
    if (held) source.shift = direction;
  };
  return (
    <div class={styles.controls}>
      <div class={styles.left}>
        <div class={styles.row}>
          <HoldButton
            label="Ganti kamera"
            class={styles.small}
            onHold={(held) => {
              if (held) source.camera = true;
            }}
          >
            Kamera
          </HoldButton>
          <HoldButton
            label="Lihat belakang"
            class={styles.small}
            onHold={(held) => {
              pads.behind = held;
            }}
          >
            Belakang
          </HoldButton>
        </div>
        <SteerPad
          onSteer={(direction) => {
            pads.steer = direction;
          }}
        />
      </div>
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
          <HoldButton
            label="Rem tangan"
            class={styles.small}
            onHold={(held) => {
              pads.handbrake = held;
            }}
          >
            Rem tangan
          </HoldButton>
        </div>
        <div class={styles.row}>
          <HoldButton
            label="Rem dan mundur"
            onHold={(held) => {
              pads.brake = held;
            }}
          >
            Rem
          </HoldButton>
          <HoldButton
            label="Gas"
            class={styles.tall}
            onHold={(held) => {
              pads.throttle = held;
            }}
          >
            Gas
          </HoldButton>
        </div>
      </div>
    </div>
  );
}
