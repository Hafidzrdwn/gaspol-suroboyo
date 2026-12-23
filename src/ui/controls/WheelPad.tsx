import { useRef, useState } from 'preact/hooks';
import { clamp } from '../../sim/math';
import styles from './TouchControls.module.css';

const FULL_TURN_RAD = 1.9;
const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Setir yang diputar dengan jempol dan kembali lurus saat dilepas. */
export function WheelPad({ onSteer }: { onSteer(steer: number): void }) {
  const grip = useRef<{ pointer: number; angle: number } | null>(null);
  const [turn, setTurn] = useState(0);
  const angleOf = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2);
  };
  const change = (next: number) => {
    setTurn(next);
    onSteer(next / FULL_TURN_RAD);
  };
  const release = (event: PointerEvent) => {
    if (event.pointerId !== grip.current?.pointer) return;
    grip.current = null;
    change(0);
  };
  return (
    <button
      type="button"
      aria-label="Setir"
      class={`${styles.wheel} ${turn === 0 ? '' : styles.held}`}
      onPointerDown={(event) => {
        if (grip.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        grip.current = { pointer: event.pointerId, angle: angleOf(event) };
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== grip.current?.pointer) return;
        const angle = angleOf(event);
        change(clamp(turn + wrapAngle(angle - grip.current.angle), -FULL_TURN_RAD, FULL_TURN_RAD));
        grip.current.angle = angle;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg viewBox="-50 -50 100 100" aria-hidden="true" style={{ transform: `rotate(${turn}rad)` }}>
        <circle r="42" fill="none" stroke="currentColor" stroke-width="11" />
        <path d="M-42 0H42M0 0V42" stroke="currentColor" stroke-width="10" />
        <circle r="12" fill="currentColor" />
      </svg>
    </button>
  );
}
