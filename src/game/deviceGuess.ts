import type { QualityTier } from '../render/quality';

interface DeviceTraits {
  isPhone: boolean;
  gpu: string;
  cores: number;
  /** Hanya Chrome dan turunannya yang memberi tahu, paling banyak 8. */
  memoryGb: number | null;
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|basic render|software/i;
/** Seri lama dan kelas bawah di HP. */
const WEAK_PHONE_GPU = /adreno \(tm\) [1-5]\d\d|mali-(t|g3|g5)|powervr/i;
const INTEGRATED_GPU = /intel|vega|radeon\(tm\) graphics|radeon graphics|microsoft/i;
const FEW_CORES = 4;
const LITTLE_MEMORY_GB = 3;

/** Titik mulai pencarian tingkat. Waktu frame yang menentukan hasil akhirnya. */
export function guessTier({ isPhone, gpu, cores, memoryGb }: DeviceTraits): QualityTier {
  if (SOFTWARE_GPU.test(gpu)) return 'low';
  const isSmall = cores <= FEW_CORES || (memoryGb !== null && memoryGb <= LITTLE_MEMORY_GB);
  if (isPhone) return isSmall || WEAK_PHONE_GPU.test(gpu) ? 'low' : 'medium';
  return isSmall || INTEGRATED_GPU.test(gpu) ? 'medium' : 'high';
}

/** Nama GPU yang sebenarnya, kalau browser membukanya. */
function gpuName(gl: WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

export function readDevice(gl: WebGL2RenderingContext): DeviceTraits {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return {
    isPhone: matchMedia('(pointer: coarse)').matches,
    gpu: gpuName(gl),
    cores: hardwareConcurrency || FEW_CORES + 1,
    memoryGb: deviceMemory ?? null,
  };
}
