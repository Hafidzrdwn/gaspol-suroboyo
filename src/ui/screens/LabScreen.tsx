import { useEffect, useRef, useState } from 'preact/hooks';
import { labWorld } from '../../debug/lab/labLayout';
import { buildLabScene } from '../../debug/lab/labScene';
import { createDebugPanel } from '../../debug/panel';
import { Drive } from '../../game/drive';
import { TouchControls } from '../controls/TouchControls';
import { DriveHud } from '../hud/DriveHud';
import styles from './LabScreen.module.css';

export function LabScreen() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drive, setDrive] = useState<Drive | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const started = new Drive(canvas.current, buildLabScene(), labWorld);
    const closePanel = createDebugPanel(started);
    setDrive(started);
    return () => {
      closePanel();
      started.dispose();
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
