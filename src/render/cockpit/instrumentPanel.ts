import {
  type Bone,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Vec3 } from '../vehicles/shapes';

export interface Reading {
  speedKmh: number;
  gear: string;
  energy: number;
  /** 0 sampai 1, dari diam ke garis merah. */
  rpmShare: number;
}

export interface InstrumentPanel {
  update(reading: Reading, dt: number): void;
  /** 0 siang, 1 malam. */
  dim(night: number): void;
  dispose(): void;
}

const WIDTH_PX = 256;
const HEIGHT_PX = 128;
const REFRESH_S = 0.1;
const LOW_ENERGY = 0.15;
const NIGHT_DIMMING = 0.45;
const FONT = '"Overpass Variable", system-ui, sans-serif';
const COLORS = {
  back: '#0e1418',
  text: '#f4f7f6',
  dim: '#33404a',
  lamp: '#ffc233',
  stop: '#ff5a4d',
} as const;

type Pen = CanvasRenderingContext2D;

function bar(pen: Pen, x: number, y: number, width: number, height: number, share: number, color: string) {
  pen.fillStyle = COLORS.dim;
  pen.fillRect(x, y, width, height);
  pen.fillStyle = color;
  pen.fillRect(x, y, width * Math.min(1, Math.max(0, share)), height);
}

function draw(pen: Pen, { speedKmh, gear, energy, rpmShare }: Reading): void {
  pen.fillStyle = COLORS.back;
  pen.fillRect(0, 0, WIDTH_PX, HEIGHT_PX);
  bar(pen, 14, 12, 228, 10, rpmShare, rpmShare > 0.9 ? COLORS.stop : COLORS.lamp);
  pen.fillStyle = COLORS.text;
  pen.textAlign = 'right';
  pen.font = `750 78px ${FONT}`;
  pen.fillText(String(speedKmh), 160, 92);
  pen.textAlign = 'left';
  pen.font = `600 18px ${FONT}`;
  pen.fillText('km/jam', 172, 92);
  pen.font = `750 38px ${FONT}`;
  pen.fillText(gear, 172, 66);
  pen.font = `600 16px ${FONT}`;
  pen.fillText('E', 14, 119);
  pen.fillText('F', 232, 119);
  bar(pen, 32, 107, 192, 12, energy, energy < LOW_ENERGY ? COLORS.stop : COLORS.text);
}

/** Layar digital yang menyala sendiri, menghadap ke mata. */
export function addInstrumentPanel(bone: Bone, at: Vec3, widthM: number, tiltRad: number): InstrumentPanel {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH_PX;
  canvas.height = HEIGHT_PX;
  const pen = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  const geometry = new PlaneGeometry(widthM, widthM / 2).rotateY(-Math.PI / 2).rotateZ(-tiltRad);
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...at).sub(bone.getWorldPosition(new Vector3()));
  bone.add(mesh);
  let waited = REFRESH_S;
  return {
    update(reading, dt) {
      waited += dt;
      if (waited < REFRESH_S || !pen) return;
      waited = 0;
      draw(pen, reading);
      texture.needsUpdate = true;
    },
    dim: (night) => material.color.setScalar(1 - NIGHT_DIMMING * night),
    dispose: () => texture.dispose(),
  };
}
