import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  type PerspectiveCamera,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import { heatShare } from '../../sim/climate';
import type { GroundFocus } from '../motion';
import { allEffects, QUALITY, type Quality } from '../quality';
import type { View } from '../renderer';
import { createBlankSurfaces } from '../textures/surfaceTexture';
import { installAir, setAir } from './air';
import { atmosphereAt } from './atmosphere';
import { placeCelestials } from './celestialPath';
import { Eye } from './eye';
import { murkAt } from './murk';
import { createSkyDome } from './skyDome';
import { SkyMirror } from './skyMirror';
import { brightnessOf, lampsAt, paintSky } from './skyPaint';
import { SunGlare } from './sunGlare';
import { SunShadow } from './sunShadow';

const GROUND_BOUNCE = '#8a7a68';
const WHITE = new Color('#ffffff');
const NO_FOG_M = 1e6;
const REFRESH_H = 1 / 1200;
/** Matahari sekuat ini membuat beda teduh dan terbuka paling terasa. */
const FULL_SUN = 3;

/** Dunia beserta langit, cahaya, kabut, dan bayangan yang mengikuti jam. */
export class Daylight {
  readonly scene = new Scene();
  readonly sun = new DirectionalLight();
  readonly sky = new HemisphereLight(WHITE, GROUND_BOUNCE);
  readonly toLight = new Vector3();
  /** Matahari atau bulan yang sebenarnya, untuk kilap. */
  readonly toShine = new Vector3();
  readonly effects = allEffects();
  /** Lama membuat tekstur permukaan, untuk panel debug. */
  surfacesMs = 0;
  /** Lama membuat bentuk dan gambar pohon. */
  treesMs = 0;
  /** 0 mati, 1 menyala: lampu jalan, jendela, dan kendaraan. */
  lamps = 0;
  /** 0 sejuk, 1 terik. Menentukan fatamorgana dan getar panas. */
  heat = 0;
  readonly eye = new Eye();
  /** Kamera di bawah permukaan Kalimas. */
  isUnderwater = false;
  /** Spion dan pantulan air digambar bergantian, jadi tidak pernah keduanya di satu frame. */
  isOddFrame = false;
  quality = QUALITY.high;
  protected readonly surfaces = { value: createBlankSurfaces() };
  protected readonly time = { value: 0 };
  /** Awan dan aspal baru tampil setelah teksturnya jadi. */
  protected hasSurfaces = false;
  /** Matahari tertutup gedung atau tajuk pohon dari tempat kamera. */
  protected isShaded = false;
  private readonly light = new Color();
  private readonly toSun = new Vector3();
  private readonly air = {
    top: new Color(),
    bottom: new Color(),
    light: this.light,
    toSun: this.toSun,
    glare: 0,
    hazePerM: 0,
    smog: 0,
    farM: 1,
  };
  private readonly skyUniforms = {
    uSurfaces: this.surfaces,
    uToMoon: { value: new Vector3() },
    uDay: { value: 1 },
    uClouds: { value: 0 },
    uTime: this.time,
  };
  private readonly dome = createSkyDome(this.skyUniforms);
  private readonly glare = new SunGlare(this.toSun);
  private readonly shadow = new SunShadow(this.sun);
  private readonly skyMirror = new SkyMirror(this.dome, this.toShine, this.sun, this.sky);
  private readonly path = {
    toSun: this.toSun,
    toMoon: this.skyUniforms.uToMoon.value,
    toLight: this.toLight,
    toShine: this.toShine,
  };
  private readonly clock: () => number;
  private readonly temperature: () => number;
  private shown = atmosphereAt(12);
  private shownHours = Number.NaN;

  constructor(clock: () => number, temperature: () => number = () => 0) {
    this.clock = clock;
    this.temperature = temperature;
    installAir();
    // Hanya penanda supaya bahan memakai kabut. Isinya diatur `setAir`.
    this.scene.fog = new Fog(WHITE);
    this.scene.add(this.sun, this.sun.target, this.shadow.cascades, this.sky, this.dome, this.glare.root);
    this.refresh(clock());
  }

  /** Kekuatan cahaya kasar 0 sampai 1, untuk benda yang tidak dihitung cahayanya. */
  get brightness(): number {
    return brightnessOf(this.sun, this.sky);
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.shadow.use(this.effects.shadow ? quality.shadow : 'none', this.effects.softShadow);
  }

  /** Dipanggil tepat sebelum dunia digambar. */
  update(camera: PerspectiveCamera, focus: GroundFocus, dt: number): void {
    const { effects, air, shown } = this;
    const hours = this.clock();
    if (!(Math.abs(hours - this.shownHours) < REFRESH_H)) this.refresh(hours);
    this.sun.color.copy(effects.light ? this.light : WHITE);
    this.time.value += dt;
    air.glare = effects.glare ? shown.glare : 0;
    air.hazePerM = effects.haze ? shown.hazePerM : 0;
    air.smog = effects.haze ? shown.smog : 0;
    air.farM = effects.haze ? this.fogFarM : NO_FOG_M;
    const depthM = WATER_LEVEL_M - camera.position.y;
    this.isUnderwater = depthM > 0;
    this.isOddFrame = !this.isOddFrame;
    setAir(this.isUnderwater ? murkAt(depthM, this.brightness) : air);
    this.skyUniforms.uClouds.value = Number(this.hasSurfaces && effects.clouds && !this.isUnderwater);
    this.dome.position.copy(camera.position);
    this.glare.update(camera, this.toSun, this.light, this.isUnderwater ? 0 : air.glare, dt);
    this.shadow.follow(focus, this.toLight);
    const isShaded = effects.adaptation && this.isShaded && !this.isUnderwater;
    this.eye.update(isShaded ? this.sunny : 0, dt);
  }

  /** 0 di malam hari, 1 saat matahari penuh menyinari jalan. */
  get sunny(): number {
    const direct = this.sun.intensity * Math.max(0, this.toLight.y);
    return Math.min(1, direct / FULL_SUN) * (1 - this.lamps);
  }

  /** Lama dunia ini digambar, untuk semua yang bergoyang. */
  get seconds(): number {
    return this.time.value;
  }

  /** Langit untuk pantulan kendaraan. */
  mirrorSky(renderer: WebGLRenderer): void {
    const { effects, quality, shownHours: hours, hasSurfaces: hasClouds } = this;
    this.skyMirror.refresh(renderer, {
      isOn: quality.skyMirror && effects.skyMirror,
      hours,
      hasClouds,
      effects,
    });
  }

  /** Menggambar dunia sekali lagi untuk cermin dan pantulan. Kota menyederhanakan isinya dulu. */
  sketch(draw: () => void): void {
    draw();
  }

  /** Pantulan di sungai, dipanggil setelah dunia digambar. Hanya kota yang punya sungai. */
  mirrorWater(_view: View, _dt: number): void {}

  /** Terang lampu jalan di tanah, 1 tepat di bawah satu lampu. Hanya kota yang punya lampu jalan. */
  lampAt(_x: number, _y: number): number {
    return 0;
  }

  /** 0 di malam hari, 1 saat matahari rendah paling menyilaukan. */
  get glarePower(): number {
    return this.air.glare;
  }

  get hasLiveMirrors(): boolean {
    return this.quality.mirrors && this.effects.mirrors;
  }

  protected get fogFarM(): number {
    return this.quality.fogFarM;
  }

  private refresh(hours: number): void {
    const { air, light, sun, sky } = this;
    this.shown = atmosphereAt(hours);
    this.shownHours = hours;
    this.heat = heatShare(this.temperature());
    const { lightPower, night } = this.shown;
    paintSky(this.shown, air, light, sky);
    this.skyUniforms.uDay.value = 1 - night;
    sun.intensity = lightPower * placeCelestials(hours, this.path);
    this.lamps = lampsAt(night);
  }
}
