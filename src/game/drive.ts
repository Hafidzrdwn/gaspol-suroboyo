import { createDriverInput, type DriverInput } from '../input/driverInput';
import { createView, type View } from '../render/renderer';
import type { Daylight } from '../render/sky/daylight';
import { type StageFrame, VehicleStage } from '../render/vehicleStage';
import { disposeTree } from '../render/vehicles/rig';
import type { VehicleSpec } from '../sim/types';
import { DriveSession, type DriveWorld, type Pose } from './driveSession';
import { Graphics } from './graphics';
import { type LoopHooks, startLoop } from './loop';
import { emptyReading, publishTelemetry, readInstruments } from './telemetry';
import { VEHICLES, type VehicleEntry } from './vehicles';

/** Menyatukan sim, masukan, dan gambar untuk satu dunia. */
export class Drive implements LoopHooks {
  readonly session: DriveSession;
  readonly input: DriverInput;
  readonly view: View;
  readonly stage: VehicleStage;
  vehicle: VehicleEntry = VEHICLES[0]!;
  /** Lama rata-rata satu langkah sim pada frame terakhir. */
  stepMs = 0;
  readonly scene: Daylight;
  readonly graphics: Graphics;
  private readonly frame: StageFrame;
  private readonly stopLoop: () => void;
  private stepsStartedMs = 0;
  private steps = 0;

  constructor(canvas: HTMLCanvasElement, scene: Daylight, world: DriveWorld) {
    this.scene = scene;
    this.view = createView(canvas);
    this.input = createDriverInput(canvas);
    this.session = new DriveSession(world, this.vehicle.spec);
    this.stage = new VehicleStage(this.view, scene, this.vehicle, this.vehicle.spec);
    this.frame = {
      motion: this.session.visual,
      look: this.input.look,
      control: this.input.control,
      grid: world.grid,
      reading: emptyReading(),
      surface: 'asphalt',
      hit: 0,
      hitSide: 'front',
    };
    this.graphics = new Graphics((quality, pixelRatio) => {
      this.view.setMaxPixelRatio(pixelRatio);
      this.scene.setQuality(quality);
      this.stage.setQuality(quality);
      world.setReach?.(quality.chunkRadius);
    });
    this.stage.snap(this.session.visual);
    this.stopLoop = startLoop(this);
  }

  /** `spec` boleh berupa salinan yang angkanya sedang disetel. */
  moveTo(pose: Pose, spec: VehicleSpec = this.session.spec): void {
    this.session.respawn(pose, spec);
    this.stage.snap(this.session.visual);
  }

  chooseVehicle(entry: VehicleEntry, spec: VehicleSpec = entry.spec): void {
    this.vehicle = entry;
    this.stage.swap(entry, spec);
    this.moveTo({ ...this.session.visual }, spec);
  }

  beforeSteps(frameSeconds: number): void {
    this.graphics.watch(frameSeconds);
    this.input.update(frameSeconds);
    if (this.input.take('reset')) this.moveTo(this.session.world.recover(this.session.visual));
    if (this.input.take('camera')) this.stage.cycleMode(this.session.visual);
    this.frame.hit = 0;
    this.stepsStartedMs = performance.now();
    this.steps = 0;
  }

  step(): void {
    this.session.step(this.input.control);
    this.input.shiftUsed();
    const { impact } = this.session;
    if (impact.speed > this.frame.hit) {
      this.frame.hit = impact.speed;
      this.frame.hitSide = impact.side;
    }
    this.steps++;
  }

  render(alpha: number, frameSeconds: number): void {
    const { session, frame, stage } = this;
    if (this.steps > 0) this.stepMs = (performance.now() - this.stepsStartedMs) / this.steps;
    const { x, y } = session.interpolate(alpha);
    session.world.visit?.(x, y);
    frame.surface = session.surface;
    readInstruments(session, frame.reading);
    publishTelemetry(session, frame.reading, stage.mode, frameSeconds);
    stage.render(frame, frameSeconds);
  }

  dispose(): void {
    this.stopLoop();
    this.input.dispose();
    this.stage.dispose();
    disposeTree(this.scene.scene);
    this.view.dispose();
  }
}
