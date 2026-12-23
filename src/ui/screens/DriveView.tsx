import { useEffect, useRef, useState } from 'preact/hooks';
import type { Drive } from '../../game/drive';
import { TouchControls } from '../controls/TouchControls';
import { DriveHud } from '../hud/DriveHud';
import styles from './DriveView.module.css';

interface DriveViewProps {
  /** Membuat permainan di kanvas. Fungsi ini hanya dibaca sekali saat dipasang. */
  open(canvas: HTMLCanvasElement): { drive: Drive; close(): void };
}

export function DriveView({ open }: DriveViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drive, setDrive] = useState<Drive | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const opened = open(canvas.current);
    setDrive(opened.drive);
    return () => {
      opened.close();
      opened.drive.dispose();
    };
  }, []);

  return (
    <div class={styles.screen}>
      <canvas ref={canvas} class={styles.canvas} />
      <DriveHud />
      {drive && <TouchControls touch={drive.input.touch} />}
    </div>
  );
}
