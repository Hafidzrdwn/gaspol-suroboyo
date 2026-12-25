export interface MipLevel {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

/** Bagian piksel yang lolos `alphaTest` dijaga tetap sama, supaya daun tidak menipis dari jauh. */
function keepCoverage(level: MipLevel, wanted: number, cutoff: number): void {
  const { data } = level;
  const counts = new Uint32Array(256);
  for (let i = 3; i < data.length; i += 4) counts[data[i]!]!++;
  let [passed, edge] = [0, 255];
  for (; edge > 1; edge--) {
    passed += counts[edge]!;
    if (passed >= wanted * (data.length / 4)) break;
  }
  const scale = (cutoff * 255) / edge;
  for (let i = 3; i < data.length; i += 4) data[i] = Math.min(255, data[i]! * scale);
}

const shareAbove = ({ data }: MipLevel, cutoff: number) => {
  let passed = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! >= cutoff * 255) passed++;
  return passed / (data.length / 4);
};

/** Separuh ukuran. Warna piksel tembus tidak ikut dihitung, supaya tepinya tidak berpinggiran. */
function halve({ data, width, height }: MipLevel): MipLevel {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const first = (y * 2 * width + x * 2) * 4;
      const [b, c, d] = [first + 4, first + width * 4, first + width * 4 + 4];
      const [wa, wb, wc, wd] = [data[first + 3]! + 1, data[b + 3]! + 1, data[c + 3]! + 1, data[d + 3]! + 1];
      const sum = wa + wb + wc + wd;
      const at = (y * w + x) * 4;
      for (let k = 0; k < 3; k++)
        out[at + k] =
          (data[first + k]! * wa + data[b + k]! * wb + data[c + k]! * wc + data[d + k]! * wd) / sum;
      out[at + 3] = sum / 4 - 1;
    }
  }
  return { data: out, width: w, height: h };
}

/** Gambar beserta versi kecilnya. `levels` dibatasi supaya petak bersebelahan tidak bercampur. */
export function mipChain(base: MipLevel, levels: number, cutoff: number): MipLevel[] {
  const wanted = shareAbove(base, cutoff);
  const chain = [base];
  while (chain.length < levels) chain.push(halve(chain.at(-1)!));
  for (const level of chain.slice(1)) keepCoverage(level, wanted, cutoff);
  return chain;
}
