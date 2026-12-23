import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import styles from './TouchControls.module.css';

interface HoldButtonProps {
  label: string;
  class?: string | undefined;
  children: ComponentChildren;
  onHold(held: boolean): void;
}

/** Tombol yang aktif selama ditekan. Hanya jari pertama yang dihitung. */
export function HoldButton({ label, class: extra = '', children, onHold }: HoldButtonProps) {
  const pointer = useRef<number | null>(null);
  const [held, setHeld] = useState(false);
  const change = (next: boolean) => {
    setHeld(next);
    onHold(next);
  };
  const release = (event: PointerEvent) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    change(false);
  };
  return (
    <button
      type="button"
      aria-label={label}
      class={`${styles.button} ${held ? styles.held : ''} ${extra}`}
      onPointerDown={(event) => {
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        change(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}
