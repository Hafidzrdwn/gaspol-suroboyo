import { useState } from 'preact/hooks';
import { changeSettings, settings } from '../../game/saveGame';
import { lastDevice } from '../../input/driverInput';
import { requestTilt } from '../../input/touch/tilt';
import type { TouchLayout } from '../../input/touch/touchInput';
import { TOUCH_SCALE } from '../../platform/saveSchema';
import { Choice, Toggle } from '../components/Choice';
import styles from './Sheet.module.css';

const LAYOUTS: Record<TouchLayout, string> = { buttons: 'Tombol', wheel: 'Setir', tilt: 'Miringkan HP' };
const KEYS = [
  ['W, S', 'gas, rem dan mundur'],
  ['A, D', 'belok'],
  ['Spasi', 'rem tangan'],
  ['H', 'klakson'],
  ['E, Q', 'naik dan turun gigi'],
  ['C, B', 'ganti kamera, lihat belakang'],
  ['R', 'kembali ke jalan'],
  ['M, Esc', 'peta, menu'],
] as const;

function TouchSettings() {
  const { touchLayout, touchScale, touchMirrored } = settings.value;
  const [isRefused, setIsRefused] = useState(false);
  const choose = async (layout: TouchLayout) => {
    const isAllowed = layout !== 'tilt' || (await requestTilt());
    setIsRefused(!isAllowed);
    changeSettings({ touchLayout: isAllowed ? layout : touchLayout });
  };
  return (
    <>
      <Choice label="Cara belok" value={touchLayout} options={LAYOUTS} onChange={choose} />
      {isRefused && <p role="alert">Sensor gerak tidak tersedia atau tidak diizinkan.</p>}
      <label class={styles.range}>
        Ukuran tombol
        <input
          type="range"
          min={TOUCH_SCALE.min}
          max={TOUCH_SCALE.max}
          step={0.1}
          value={touchScale}
          onInput={(event) => changeSettings({ touchScale: event.currentTarget.valueAsNumber })}
        />
      </label>
      <Toggle
        label="Tukar sisi kiri dan kanan"
        checked={touchMirrored}
        onChange={(checked) => changeSettings({ touchMirrored: checked })}
      />
    </>
  );
}

export function ControlSettings() {
  const hasTouch = lastDevice.value === 'touch' || matchMedia('(any-pointer: coarse)').matches;
  return (
    <section class={styles.group}>
      <h3>Kontrol</h3>
      {hasTouch && <TouchSettings />}
      {lastDevice.value !== 'touch' && (
        <dl class={styles.keys}>
          {KEYS.map(([key, use]) => (
            <>
              <dt>{key}</dt>
              <dd>{use}</dd>
            </>
          ))}
        </dl>
      )}
    </section>
  );
}
