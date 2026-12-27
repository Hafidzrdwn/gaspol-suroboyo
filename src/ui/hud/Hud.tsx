import type { ComponentChildren } from 'preact';
import { destination, remainingM } from '../../game/guide';
import { clockText, isDown, temperature } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import type { TouchPads } from '../../input/touch/touchInput';
import { Digits } from '../components/Digits';
import { formatDistance } from '../formatDistance';
import { releaseThen } from '../releaseThen';
import { HintLine } from './HintLine';
import styles from './Hud.module.css';
import { RescueNotice } from './RescueNotice';
import { RoadSign } from './RoadSign';
import { ServicePrompt } from './ServicePrompt';
import { Speedometer } from './Speedometer';

interface HudProps {
  miniMap?: ComponentChildren;
  onMenu?: () => void;
  /** Kosong di dunia tanpa SPBU dan bengkel. */
  pads?: TouchPads;
}

/** Semua keterangan di tepi layar. Tengah layar milik jalan. */
export function Hud({ miniMap, onMenu, pads }: HudProps) {
  const goal = destination.value;
  return (
    <div class={styles.hud} data-device={lastDevice}>
      <div class={styles.dim} data-shown={isDown} />
      <RescueNotice />
      <div class={`${styles.clock} ${styles.tag}`}>
        <Digits text={clockText.value} /> WIB, <Digits text={`${temperature.value}`} />°
      </div>
      <RoadSign />
      {onMenu && (
        <button type="button" class={`${styles.menu} ${styles.tag}`} onClick={releaseThen(onMenu)}>
          Menu
        </button>
      )}
      <div class={styles.place}>
        {miniMap}
        {goal && (
          <span class={styles.tag}>
            {goal.name}, {formatDistance(remainingM.value)}
          </span>
        )}
      </div>
      <div class={styles.speed}>
        <Speedometer />
      </div>
      <div class={styles.center}>
        {pads && <ServicePrompt pads={pads} />}
        <HintLine />
      </div>
    </div>
  );
}
