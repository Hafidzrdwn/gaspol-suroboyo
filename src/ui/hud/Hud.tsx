import type { ComponentChildren } from 'preact';
import { destination, remainingM } from '../../game/guide';
import { clockText } from '../../game/telemetry';
import { lastDevice } from '../../input/driverInput';
import { Digits } from '../components/Digits';
import { formatDistance } from '../formatDistance';
import { releaseThen } from '../releaseThen';
import { HintLine } from './HintLine';
import styles from './Hud.module.css';
import { RoadSign } from './RoadSign';
import { Speedometer } from './Speedometer';

interface HudProps {
  miniMap?: ComponentChildren;
  onMenu?: () => void;
}

/** Semua keterangan di tepi layar. Tengah layar milik jalan. */
export function Hud({ miniMap, onMenu }: HudProps) {
  const goal = destination.value;
  return (
    <div class={styles.hud} data-device={lastDevice}>
      <div class={`${styles.clock} ${styles.tag}`}>
        <Digits text={clockText.value} /> WIB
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
      <HintLine />
    </div>
  );
}
