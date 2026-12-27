import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import styles from './Panel.module.css';

interface PanelProps {
  title: string;
  /** Pengganti tulisan judul di kepala panel. */
  heading?: ComponentChildren;
  /** `side` masuk dari kanan, `full` menutup layar. */
  shape?: 'side' | 'full';
  closeLabel?: string;
  /** Tombol yang membuka panel ini, supaya bisa menutupnya juga. */
  closeKey?: string;
  onClose(): void;
  children: ComponentChildren;
}

/** Panel menu. `<dialog>` mengurung fokus, dan Esc menutupnya. */
export function Panel({
  title,
  heading,
  shape = 'side',
  closeLabel = 'Kembali',
  closeKey,
  onClose,
  children,
}: PanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const before = document.activeElement;
    dialog.current?.showModal();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      class={`${styles.panel} ${styles[shape]}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Esc yang kedua bisa menutup dialog langsung tanpa peristiwa cancel.
      onClose={onClose}
      onKeyDown={(event) => {
        // Huruf yang sama harus tetap bisa diketik di kolom cari.
        if (event.code === closeKey && !(event.target instanceof HTMLInputElement)) onClose();
      }}
    >
      <header class={styles.header}>
        {heading ?? <h2 class={styles.title}>{title}</h2>}
        {/* Bukan kolom cari di kepala panel, supaya papan ketik HP tidak langsung terbuka. */}
        <button type="button" class={styles.close} autofocus onClick={onClose}>
          {closeLabel}
        </button>
      </header>
      {children}
    </dialog>
  );
}
