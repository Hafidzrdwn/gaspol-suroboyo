import type { LookOffset } from '../render/camera/cameraModes';
import type { StageFrame } from '../render/stageFrame';
import type { ControlInput } from '../sim/types';
import type { DriveFeedback } from './driveFeedback';
import type { DriveSession, DriveWorld } from './driveSession';
import { emptyReading } from './telemetry';

/** Isi gambar yang dipakai ulang tiap frame, sebelum pemain bergerak. */
export const firstFrame = (
  world: DriveWorld,
  session: DriveSession,
  input: { look: LookOffset; control: ControlInput },
  { hits }: DriveFeedback,
): StageFrame => ({
  motion: session.visual,
  look: input.look,
  control: input.control,
  grid: world.grid,
  reading: emptyReading(),
  surface: 'asphalt',
  ground: 0,
  ...hits,
  groundAt: (x, y) => world.heightAt?.(x, y) ?? 0,
  condition: session.state.condition,
  down: 0,
});
