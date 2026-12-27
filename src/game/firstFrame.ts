import type { LookOffset } from '../render/camera/cameraModes';
import type { StageFrame } from '../render/stageFrame';
import { downShare } from '../sim/fall';
import type { ControlInput } from '../sim/types';
import type { DriveFeedback } from './driveFeedback';
import type { DriveSession } from './driveSession';
import type { DriveWorld } from './driveWorld';
import { emptyReading, readInstruments } from './telemetry';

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
  dust: 0,
  ground: 0,
  ...hits,
  groundAt: (x, y) => world.heightAt?.(x, y) ?? 0,
  floorAt: (x, y) => world.solids?.groundAt(x, y) ?? 0,
  condition: session.state.condition,
  down: 0,
  flung: null,
  wetS: 0,
});

/** Menyalin keadaan sim terbaru. Geraknya sendiri sudah diinterpolasi di `session.visual`. */
export function refreshFrame(frame: StageFrame, session: DriveSession): void {
  const { state, visual, river } = session;
  frame.ground = frame.groundAt(visual.x, visual.y);
  frame.surface = session.surface;
  frame.dust = session.world.dustAt?.(visual.x, visual.y) ?? 0;
  frame.condition = state.condition;
  frame.down = downShare(state);
  frame.flung = river.riderAt(visual.flightS);
  frame.wetS = state.wetS;
  readInstruments(session, frame.reading);
}
