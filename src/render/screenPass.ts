import { ShaderMaterial, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Material untuk satu gambar selayar. */
export const screenMaterial = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });

/** Menggambar selayar penuh ke `target`, atau ke kanvas kalau `null`. */
export class ScreenPass {
  private readonly renderer: WebGLRenderer;
  private readonly quad = new FullScreenQuad();

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
  }

  draw(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    this.quad.material = material;
    this.quad.render(this.renderer);
  }

  dispose(): void {
    this.quad.dispose();
  }
}
