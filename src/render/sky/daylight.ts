import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  type PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { GroundFocus } from '../motion';
import { allEffects, QUALITY, type Quality } from '../quality';
import { atmosphereAt, type Rgb } from './atmosphere';
import { placeCelestials } from './celestialPath';
import { createSkyDome, emptySky } from './skyDome';
import { SunShadow } from './sunShadow';

const GROUND_BOUNCE = '#8a7a68';
const WHITE = new Color('#ffffff');
/** Cahaya langit dibuat lebih pucat dari langitnya, supaya sisi teduh tidak biru pekat. */
const SKY_LIGHT_PALE = 0.4;
const FOG_NEAR_SHARE = 0.22;
const NO_FOG_M = 1e6;
/** Lampu menyala bertahap di sekitar ambang malam 0,35. */
const LAMPS_ON = { from: 0.35, to: 0.45 } as const;
const REFRESH_H = 1 / 1200;

const setRgb = (color: Color, [r, g, b]: Rgb) => color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);

/** Dunia beserta langit, cahaya, kabut, dan bayangan yang mengikuti jam. */
export class Daylight {
  readonly scene = new Scene();
  readonly sun = new DirectionalLight();
  readonly sky = new HemisphereLight(WHITE, GROUND_BOUNCE);
  readonly toLight = new Vector3();
  readonly effects = allEffects();
  /** Lama membuat tekstur permukaan, untuk panel debug. */
  surfacesMs = 0;
  /** Lama membuat bentuk dan gambar pohon. */
  treesMs = 0;
  /** 0 mati, 1 menyala: lampu jalan, jendela, dan kendaraan. */
  lamps = 0;
  protected quality = QUALITY.high;
  protected readonly colors = emptySky();
  private readonly fog = new Fog(WHITE);
  private readonly dome = createSkyDome(this.colors);
  private readonly shadow = new SunShadow(this.sun);
  private readonly path = { ...this.colors, toLight: this.toLight };
  private readonly clock: () => number;
  private shownHours = Number.NaN;

  constructor(clock: () => number) {
    this.clock = clock;
    this.scene.fog = this.fog;
    this.scene.add(this.sun, this.sun.target, this.sky, this.dome);
    this.refresh(clock());
  }

  /** Kekuatan cahaya kasar 0 sampai 1, untuk benda yang tidak dihitung cahayanya. */
  get brightness(): number {
    return Math.min(1, 0.12 + (this.sun.intensity + this.sky.intensity) / 4);
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.shadow.use(this.effects.shadow ? quality.shadow : 'none');
  }

  /** Dipanggil tepat sebelum dunia digambar. */
  update(camera: PerspectiveCamera, focus: GroundFocus, _dt: number): void {
    const hours = this.clock();
    if (!(Math.abs(hours - this.shownHours) < REFRESH_H)) this.refresh(hours);
    if (this.effects.light) this.sun.color.copy(this.colors.light);
    else this.sun.color.copy(WHITE);
    const far = this.effects.haze ? this.fogFarM : NO_FOG_M;
    this.fog.near = this.effects.haze ? far * FOG_NEAR_SHARE : far / 2;
    this.fog.far = far;
    this.dome.position.copy(camera.position);
    this.shadow.follow(focus, this.toLight);
  }

  protected get fogFarM(): number {
    return this.quality.fogFarM;
  }

  private refresh(hours: number): void {
    const { colors, sun, sky } = this;
    const { skyTop, skyBottom, light, lightPower, skyPower, night } = atmosphereAt(hours);
    this.shownHours = hours;
    setRgb(colors.top, skyTop);
    setRgb(colors.bottom, skyBottom);
    setRgb(colors.light, light);
    colors.night.value = night;
    this.fog.color.copy(colors.bottom);
    sun.intensity = lightPower * placeCelestials(hours, this.path);
    // Hanya rona langit yang dipakai. Terangnya sudah diatur `skyPower`.
    const { r, g, b } = colors.top;
    sky.color
      .copy(colors.top)
      .multiplyScalar(1 / Math.max(r, g, b))
      .lerp(WHITE, SKY_LIGHT_PALE);
    sky.intensity = skyPower;
    this.lamps = Math.min(1, Math.max(0, (night - LAMPS_ON.from) / (LAMPS_ON.to - LAMPS_ON.from)));
  }
}
