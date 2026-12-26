import { type Texture, Vector2, WebGLRenderTarget } from 'three';
import { type ScreenPass, screenMaterial } from './screenPass';

/** Gambar pertama seperempat ukuran layar, lalu tiap tingkat setengahnya lagi. */
const FIRST_SCALE = 0.25;
const LEVELS = 5;
/** Yang lebih terang dari ini berpendar. Batas atasnya menahan satu piksel silau supaya tidak berkedip. */
const BRIGHT = { from: 1.1, to: 1.35, most: 12 } as const;

/** Empat ketukan di antara piksel mencakup 4 x 4 piksel asal. */
const SHRINK = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uTexel;
uniform float uCut;
varying vec2 vUv;
vec3 bright(vec2 at) {
  vec3 seen = min(texture2D(uFrom, at).rgb, vec3(${BRIGHT.most}.0));
  float light = dot(seen, vec3(0.299, 0.587, 0.114));
  return seen * mix(1.0, smoothstep(${BRIGHT.from}, ${BRIGHT.to}, light), uCut);
}
void main() {
  vec3 sum = bright(vUv + uTexel) + bright(vUv - uTexel);
  sum += bright(vUv + uTexel * vec2(1.0, -1.0)) + bright(vUv + uTexel * vec2(-1.0, 1.0));
  gl_FragColor = vec4(sum * 0.25, 1.0);
}
`;
const GROW = /* glsl */ `
uniform sampler2D uFrom;
uniform sampler2D uWide;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 wide(float x, float y) { return texture2D(uWide, vUv + uTexel * vec2(x, y)).rgb; }
void main() {
  vec3 near = wide(1.0, 0.0) + wide(-1.0, 0.0) + wide(0.0, 1.0) + wide(0.0, -1.0);
  vec3 corner = wide(1.0, 1.0) + wide(-1.0, 1.0) + wide(1.0, -1.0) + wide(-1.0, -1.0);
  vec3 blurred = (wide(0.0, 0.0) * 4.0 + near * 2.0 + corner) / 16.0;
  gl_FragColor = vec4(texture2D(uFrom, vUv).rgb + blurred, 1.0);
}
`;

const target = (options: object) => new WebGLRenderTarget(1, 1, { ...options, depthBuffer: false });

/** Pendar di sekitar benda terang: gambar dikecilkan bertahap, lalu dibesarkan sambil dijumlahkan. */
export class Glow {
  private readonly small: WebGLRenderTarget[];
  private readonly large: WebGLRenderTarget[];
  private readonly shrink = screenMaterial(SHRINK, {
    uFrom: { value: null },
    uTexel: { value: new Vector2() },
    uCut: { value: 1 },
  });
  private readonly grow = screenMaterial(GROW, {
    uFrom: { value: null },
    uWide: { value: null },
    uTexel: { value: new Vector2() },
  });

  constructor(options: object) {
    this.small = Array.from({ length: LEVELS }, () => target(options));
    this.large = Array.from({ length: LEVELS - 1 }, () => target(options));
  }

  get texture(): Texture {
    return this.large[0]!.texture;
  }

  setSize(width: number, height: number): void {
    for (const [level, small] of this.small.entries()) {
      const scale = FIRST_SCALE / 2 ** level;
      const size = [Math.ceil(width * scale), Math.ceil(height * scale)] as const;
      small.setSize(...size);
      this.large[level]?.setSize(...size);
    }
  }

  render(screen: ScreenPass, from: WebGLRenderTarget): void {
    const { shrink, grow, small, large } = this;
    for (const [level, to] of small.entries()) {
      const source = small[level - 1] ?? from;
      shrink.uniforms.uFrom!.value = source.texture;
      // Gambar pertama mengecil empat kali, jadi ketukannya lebih renggang.
      shrink.uniforms.uTexel!.value.set(1 / source.width, 1 / source.height).multiplyScalar(level ? 0.5 : 1);
      shrink.uniforms.uCut!.value = Number(level === 0);
      screen.draw(shrink, to);
    }
    for (let level = LEVELS - 2; level >= 0; level--) {
      const wide = large[level + 1] ?? small[LEVELS - 1]!;
      grow.uniforms.uFrom!.value = small[level]!.texture;
      grow.uniforms.uWide!.value = wide.texture;
      grow.uniforms.uTexel!.value.set(1 / wide.width, 1 / wide.height);
      screen.draw(grow, large[level]!);
    }
  }

  dispose(): void {
    for (const part of [...this.small, ...this.large, this.shrink, this.grow]) part.dispose();
  }
}
