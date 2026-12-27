import { muffleSound } from '../audio/soundBus';
import { createDriverInput, type DriverInput } from '../input/driverInput';
import type { CameraMode } from '../render/camera/cameraModes';
import { createView, type View } from '../render/renderer';
import type { Daylight } from '../render/sky/daylight';
import type { StageFrame } from '../render/stageFrame';
import { VehicleStage } from '../render/vehicleStage';
import { disposeTree } from '../render/vehicles/rig';
import { warmUp } from '../render/warmUp';
import type { VehicleSpec } from '../sim/types';
import type { Pose } from '../world/roadPose';
import { CityTour } from './cityTour';
import { DriveFeedback } from './driveFeedback';
import { DriveSession } from './driveSession';
import type { DriveWorld } from './driveWorld';
import { firstFrame, refreshFrame } from './firstFrame';
import { Graphics } from './graphics';
import { type LoopHooks, startLoop } from './loop';
import { QualitySwitch } from './qualitySwitch';
import { settings } from './saveGame';
import { publishTelemetry } from './telemetry';
import { VEHICLES, type VehicleEntry } from './vehicles';

/** `title` memutar kamera layar judul, `pause` menahan sim tapi dunia tetap digambar. */
export type Phase = 'title' | 'drive' | 'pause';

/** Menyatukan sim, masukan, dan gambar untuk satu dunia. */
export class Drive implements LoopHooks {
  readonly session: DriveSession;
  readonly input: DriverInput;
  readonly view: View;
  readonly stage: VehicleStage;
  vehicle: VehicleEntry = VEHICLES[0]!;
  /** Lama rata-rata satu langkah sim pada frame terakhir. */
  stepMs = 0;
  /** Jumlah gambar sejak dibuka, untuk panel debug. */
  framesDrawn = 0;
  readonly scene: Daylight;
  readonly graphics: Graphics;
  readonly feedback = new DriveFeedback();
  phase: Phase = 'drive';
  /** Benar setelah pemain pernah memegang kendali, jadi posisinya layak disimpan. */
  hasDriven = false;
  /** Layar tertutup peta penuh, jadi dunia tidak perlu digambar. */
  covered = false;
  onTick: (frameSeconds: number) => void = () => {};
  /** Setelah dunia digambar, jadi letak kameranya sudah pasti. */
  onDrawn: (frameSeconds: number) => void = () => {};
  onPause: () => void = () => {};
  onCamera: (mode: CameraMode) => void = () => {};
  onRequest: (request: 'menu' | 'map') => void = () => {};
  private readonly tour: CityTour;
  private readonly quality: QualitySwitch;
  private readonly frame: StageFrame;
  private readonly stopLoop: () => void;
  private isReady = false;
  private isClosed = false;
  private stepsStartedMs = 0;
  private steps = 0;
  /** Lebih pendek dari lama frame selama gerak lambat. */
  private simSeconds = 0;

  constructor(canvas: HTMLCanvasElement, scene: Daylight, world: DriveWorld) {
    this.scene = scene;
    this.tour = new CityTour(world);
    this.view = createView(canvas);
    this.input = createDriverInput(canvas);
    this.session = new DriveSession(world, this.vehicle.spec);
    this.stage = new VehicleStage(this.view, scene, this.vehicle, this.vehicle.spec);
    this.frame = firstFrame(world, this.session, this.input, this.feedback);
    const gl = this.view.renderer.getContext() as WebGL2RenderingContext;
    this.quality = new QualitySwitch({ view: this.view, scene, stage: this.stage, world });
    this.graphics = new Graphics(gl, settings.peek().detected, {
      setPixels: this.view.setPixels,
      setQuality: (quality) => this.quality.to(quality, this.isReady),
    });
    this.stage.snap(this.session.visual);
    this.stopLoop = startLoop(this);
  }

  get shortestFrameMs(): number {
    return this.graphics.shortestFrameMs;
  }

  /** Dunia baru digambar setelah semua shadernya siap. */
  async prepare(): Promise<void> {
    const { view, stage, frame, scene: world } = this;
    await warmUp({ view, world, stage, frame }, () => this.isClosed);
    this.isReady = !this.isClosed;
  }

  setPhase(phase: Phase): void {
    if (phase === this.phase) return;
    const { visual } = this.session;
    if (this.phase === 'drive') this.onPause();
    if (this.phase === 'title') this.stage.snap(visual);
    if (phase === 'title') this.tour.start(visual);
    this.phase = phase;
    this.hasDriven ||= phase === 'drive';
    if (phase === 'drive') this.graphics.startDriving();
    this.input.setDriving(phase === 'drive');
    if (phase !== 'drive') this.feedback.quiet();
  }

  /** `spec` boleh berupa salinan yang angkanya sedang disetel. */
  moveTo(pose: Pose, spec: VehicleSpec = this.session.spec): void {
    this.session.respawn(pose, spec);
    this.stage.snap(this.session.visual);
  }

  /** Kembali ke jalan terdekat. */
  recover(): void {
    this.moveTo(this.session.world.recover(this.session.visual));
  }

  chooseVehicle(entry: VehicleEntry, spec: VehicleSpec = entry.spec): void {
    this.vehicle = entry;
    this.stage.swap(entry, spec);
    this.moveTo({ ...this.session.visual }, spec);
  }

  beforeSteps(frameSeconds: number): number {
    this.framesDrawn++;
    // Selama kota dimuat, frame tersendat bukan karena kualitasnya.
    if (this.isReady && !this.covered && this.phase !== 'pause' && !this.session.world.isLoading?.())
      this.graphics.watch(frameSeconds, this.phase === 'title');
    this.input.update(frameSeconds);
    this.answerRequests();
    this.simSeconds = this.feedback.begin(frameSeconds);
    this.stepsStartedMs = performance.now();
    this.steps = 0;
    return this.simSeconds;
  }

  step(): void {
    if (this.phase !== 'drive' || !this.isReady) return;
    const { moves } = this.session;
    this.session.step(this.input.control);
    if (this.session.moves !== moves) this.stage.snap(this.session.visual);
    this.input.shiftUsed();
    this.feedback.feel(this.session);
    this.steps++;
  }

  render(alpha: number, frameSeconds: number): void {
    if (!this.isReady || this.covered) return;
    if (this.phase === 'title') {
      this.renderTitle(frameSeconds);
      return;
    }
    const { session, frame, stage } = this;
    const isRunning = this.phase === 'drive';
    if (this.steps > 0) this.stepMs = (performance.now() - this.stepsStartedMs) / this.steps;
    const { x, y } = session.interpolate(isRunning ? alpha : 1);
    session.world.visit?.(x, y, session.shownSeconds);
    refreshFrame(frame, session);
    const { isUnderwater } = this.scene;
    publishTelemetry(session, frame.reading, { mode: stage.mode, isUnderwater }, frameSeconds);
    muffleSound(isUnderwater);
    if (isRunning) {
      this.onTick(frameSeconds);
      this.feedback.play(session, this.input, frame.ground);
    }
    Object.assign(frame, this.feedback.hits);
    stage.render(frame, isRunning ? this.simSeconds : 0);
    if (isRunning) this.onDrawn(frameSeconds);
  }

  dispose(): void {
    this.isClosed = true;
    this.quality.cancel();
    this.stopLoop();
    this.feedback.quiet();
    this.input.dispose();
    this.stage.dispose();
    disposeTree(this.scene.scene);
    this.view.dispose();
  }

  private renderTitle(frameSeconds: number): void {
    const { tour, session, stage } = this;
    tour.update(frameSeconds);
    session.idle(frameSeconds);
    session.world.visit?.(tour.camera.x, tour.camera.y, session.shownSeconds);
    stage.renderTour(tour.camera, session.visual, frameSeconds);
  }

  private answerRequests(): void {
    const { input, session, stage } = this;
    const [reset, camera] = [input.take('reset'), input.take('camera')];
    if (this.phase === 'drive') {
      if (reset) this.recover();
      if (camera) {
        stage.cycleMode(session.visual);
        this.onCamera(stage.mode);
      }
    } else input.shiftUsed();
    for (const request of ['menu', 'map'] as const) if (input.take(request)) this.onRequest(request);
  }
}
