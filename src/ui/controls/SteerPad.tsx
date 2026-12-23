import { useRef, useState } from 'preact/hooks';
import styles from './TouchControls.module.css';

type Direction = -1 | 0 | 1;

interface SteerPadProps {
  onSteer(direction: Direction): void;
}

/** Dua tombol belok dalam satu kontrol, jadi jempol bisa digeser tanpa diangkat. */
export function SteerPad({ onSteer }: SteerPadProps) {
  const pointer = useRef<number | null>(null);
  const [direction, setDirection] = useState<Direction>(0);
  const change = (next: Direction) => {
    setDirection(next);
    onSteer(next);
  };
  const follow = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    if (event.pointerId !== pointer.current) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    change(event.clientX < left + width / 2 ? -1 : 1);
  };
  const release = (event: PointerEvent) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    change(0);
  };
  const look = (side: Direction) => `${styles.button} ${direction === side ? styles.held : ''}`;
  return (
    <button
      type="button"
      aria-label="Kemudi"
      class={styles.steer}
      onPointerDown={(event) => {
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event);
      }}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span class={look(-1)}>&lt;</span>
      <span class={look(1)}>&gt;</span>
    </button>
  );
}
