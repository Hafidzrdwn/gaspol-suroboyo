import type { Scene } from 'three';
import { createDriverInput, type DriverInput } from '../input/driverInput';
import { ChaseCamera } from '../render/camera/chaseCamera';
import { createView, type View } from '../render/renderer';
import { disposeTree } from '../render/vehicles/rig';
import { VehicleView } from '../render/vehicles/vehicleView';
import type { VehicleSpec } from '../sim/types';
import { DriveSession, type DriveWorld } from './driveSession';
import { type LoopHooks, startLoop } from './loop';
import { publishTelemetry } from './telemetry';
import { VEHICLES, type VehicleEntry } from './vehicles';

const BRAKING_MS = 0.3;

/** Menyatukan sim, masukan, dan gambar untuk satu dunia. */
export class Drive implements LoopHooks {
  readonly session: DriveSession;
  readonly input: DriverInput;
  readonly view: View;
  vehicle: VehicleEntry = VEHICLES[0]!;
  /** Lama rata-rata satu langkah sim pada frame terakhir. */
  stepMs = 0;
  private readonly scene: Scene;
  private readonly camera: ChaseCamera;
  private readonly stopLoop: () => void;
  private body: VehicleView;
  private stepsStartedMs = 0;
  private steps = 0;

  constructor(canvas: HTMLCanvasElement, scene: Scene, world: DriveWorld) {
    const { spec, paint, build } = this.vehicle;
    this.scene = scene;
    this.view = createView(canvas);
    this.input = createDriverInput();
    this.session = new DriveSession(world, spec);
    this.camera = new ChaseCamera(this.view.camera, spec.cls);
    this.body = new VehicleView(build(paint), spec);
    scene.add(this.body.model.root);
    this.restart();
    this.stopLoop = startLoop(this);
  }

  /** Kembali ke titik mulai. `spec` boleh berupa salinan yang angkanya sedang disetel. */
  restart(spec: VehicleSpec = this.session.spec): void {
    this.session.respawn(this.session.world.start, spec);
    this.camera.snap(this.session.visual, spec.cls);
  }

  chooseVehicle(entry: VehicleEntry, spec: VehicleSpec = entry.spec): void {
    this.vehicle = entry;
    this.body.dispose();
    this.body = new VehicleView(entry.build(entry.paint), spec);
    this.scene.add(this.body.model.root);
    this.restart(spec);
  }

  beforeSteps(frameSeconds: number): void {
    this.input.update(frameSeconds);
    if (this.input.takeReset()) this.restart();
    this.stepsStartedMs = performance.now();
    this.steps = 0;
  }

  step(): void {
    this.session.step(this.input.control);
    this.input.shiftUsed();
    this.steps++;
  }

  render(alpha: number, frameSeconds: number): void {
    if (this.steps > 0) this.stepMs = (performance.now() - this.stepsStartedMs) / this.steps;
    const { brake, handbrake } = this.input.control;
    const visual = this.session.interpolate(alpha);
    this.body.update(visual, handbrake || (brake > 0 && visual.speed > BRAKING_MS), frameSeconds);
    this.camera.update(visual, this.session.world.grid, frameSeconds);
    publishTelemetry(this.session, frameSeconds);
    this.view.render(this.scene);
  }

  dispose(): void {
    this.stopLoop();
    this.input.dispose();
    disposeTree(this.scene);
    this.view.dispose();
  }
}
