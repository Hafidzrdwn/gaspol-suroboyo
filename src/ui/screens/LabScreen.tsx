import { labWorld } from '../../debug/lab/labLayout';
import { buildLabScene } from '../../debug/lab/labScene';
import { createDebugPanel } from '../../debug/panel';
import { Drive } from '../../game/drive';
import { DriveView } from './DriveView';

function openLab(canvas: HTMLCanvasElement) {
  const drive = new Drive(canvas, buildLabScene(), labWorld);
  void drive.prepare();
  return { drive, close: createDebugPanel(drive, null) };
}

export const LabScreen = () => <DriveView open={openLab} />;
