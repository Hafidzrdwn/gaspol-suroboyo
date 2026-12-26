import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  type PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import type { GroundFocus } from '../motion';
import { allEffects, QUALITY, type Quality } from '../quality';
import type { View } from '../renderer';
import { createBlankSurfaces } from '../textures/surfaceTexture';
import { installAir, setAir } from './air';
import { atmosphereAt } from './atmosphere';
import { placeCelestials } from './celestialPath';
import { murkAt } from './murk';
import { createSkyDome } from './skyDome';
import { SkyMirror, skyLook } from './skyMirror';
import { SunGlare } from './sunGlare';
import { SunShadow } from './sunShadow';
import { setFromScreen } from './toneCurve';

const GROUND_BOUNCE = '#8a7a68';
const WHITE = new Color('#ffffff');
/** Cahaya langit dibuat lebih pucat dari langitnya, supaya sisi teduh tidak biru pekat. */
const SKY_LIGHT_PALE = 0.55;
const NO_FOG_M = 1e6;
/** Lampu menyala bertahap di sekitar ambang malam 0,35. */
const LAMPS_ON = { from: 0.35, to: 0.45 } as const;
const REFRESH_H = 1 / 1200;
/** Selama ini langit yang dipantulkan kendaraan belum terasa berbeda. */
const MIRROR_STALE_H = 0.1;
/** Jumlah kekuatan matahari dan langit di siang terik. */
const FULL_POWER = 5.4;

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
  /** Kamera di bawah permukaan Kalimas. */
  isUnderwater = false;
  /** Spion dan pantulan air digambar bergantian, jadi tidak pernah keduanya di satu frame. */
  isOddFrame = false;
  protected quality = QUALITY.high;
  protected readonly surfaces = { value: createBlankSurfaces() };
  protected readonly time = { value: 0 };
  /** Awan dan aspal baru tampil setelah teksturnya jadi. */
  protected hasSurfaces = false;
  private readonly light = new Color();
  private readonly toSun = new Vector3();
  private readonly air = {
    top: new Color(),
    bottom: new Color(),
    light: this.light,
    toSun: this.toSun,
    glare: 0,
    hazePerM: 0,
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
  private readonly skyMirror = new SkyMirror(this.dome, this.sun, this.sky);
  private mirroredHours = Number.NaN;
  private mirroredClouds = false;
  private readonly path = {
    toSun: this.toSun,
    toMoon: this.skyUniforms.uToMoon.value,
    toLight: this.toLight,
    toShine: this.toShine,
  };
  private readonly clock: () => number;
  private shown = atmosphereAt(12);
  private shownHours = Number.NaN;

  constructor(clock: () => number) {
    this.clock = clock;
    installAir();
    // Hanya penanda supaya bahan memakai kabut. Isinya diatur `setAir`.
    this.scene.fog = new Fog(WHITE);
    this.scene.add(this.sun, this.sun.target, this.shadow.cascades, this.sky, this.dome, this.glare.root);
    this.refresh(clock());
  }

  /** Kekuatan cahaya kasar 0 sampai 1, untuk benda yang tidak dihitung cahayanya. */
  get brightness(): number {
    return Math.min(1, 0.12 + (this.sun.intensity + this.sky.intensity) / FULL_POWER);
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
    air.farM = effects.haze ? this.fogFarM : NO_FOG_M;
    const depthM = WATER_LEVEL_M - camera.position.y;
    this.isUnderwater = depthM > 0;
    this.isOddFrame = !this.isOddFrame;
    setAir(this.isUnderwater ? murkAt(depthM, this.brightness) : air);
    this.skyUniforms.uClouds.value = Number(this.hasSurfaces && effects.clouds && !this.isUnderwater);
    this.dome.position.copy(camera.position);
    this.glare.update(camera, this.toSun, this.light, this.isUnderwater ? 0 : air.glare, dt);
    this.shadow.follow(focus, this.toLight);
  }

  /** Langit untuk pantulan kendaraan, digambar ulang hanya kalau sudah berubah. */
  mirrorSky(renderer: WebGLRenderer): void {
    const { effects, hasSurfaces, shownHours } = this;
    const isOn = this.quality.skyMirror && effects.skyMirror;
    skyLook.uHasSky.value = Number(isOn);
    skyLook.uToShine.value = this.toShine;
    skyLook.uShine.value = Number(effects.gloss);
    skyLook.uRim.value = Number(effects.rim);
    const isFresh = Math.abs(shownHours - this.mirroredHours) < MIRROR_STALE_H;
    if (!isOn || (isFresh && this.mirroredClouds === hasSurfaces)) return;
    this.skyMirror.draw(renderer, this.sun, this.sky);
    this.mirroredHours = shownHours;
    this.mirroredClouds = hasSurfaces;
  }

  /** Pantulan di sungai, dipanggil setelah dunia digambar. Hanya kota yang punya sungai. */
  mirrorWater(_view: View, _dt: number): void {}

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
    const { skyTop, skyBottom, lightPower, skyPower, night, light: shine } = this.shown;
    setFromScreen(air.top, skyTop);
    setFromScreen(air.bottom, skyBottom);
    light.setRGB(shine[0] / 255, shine[1] / 255, shine[2] / 255, SRGBColorSpace);
    this.skyUniforms.uDay.value = 1 - night;
    sun.intensity = lightPower * placeCelestials(hours, this.path);
    // Hanya rona langit yang dipakai. Terangnya sudah diatur `skyPower`.
    const { r, g, b } = air.top;
    sky.color
      .copy(air.top)
      .multiplyScalar(1 / Math.max(r, g, b))
      .lerp(WHITE, SKY_LIGHT_PALE);
    sky.intensity = skyPower;
    this.lamps = Math.min(1, Math.max(0, (night - LAMPS_ON.from) / (LAMPS_ON.to - LAMPS_ON.from)));
  }
}
