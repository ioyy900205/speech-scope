import { columns, bands, bins, previewBytes } from "../shared/preview";
import { analyzer } from "../shared/spectrum";

export function renderPreview(data: Float32Array, rate: number) {
  const bytes = new Uint8Array(previewBytes);
  new Uint32Array(bytes.buffer, 0, 1)[0] = data.length;
  if (!data.length) return bytes;
  const env = new Float32Array(bytes.buffer, 8, bins * 2);
  let peak = 0;
  for (let i = 0; i < bins; i++) {
    const start = Math.floor((i * data.length) / bins),
      end = Math.floor(((i + 1) * data.length) / bins);
    let min = data[start],
      max = min;
    for (let j = start + 1; j < end; j++) {
      const value = data[j];
      if (value < min) min = value;
      if (value > max) max = value;
    }
    peak = Math.max(peak, max, -min);
    env[2 * i] = min;
    env[2 * i + 1] = max;
  }
  new Float32Array(bytes.buffer, 4, 1)[0] = peak;
  const spec = new Uint8Array(bytes.buffer, 8 + bins * 8);
  // Cap preview FFT cost independently of the source sample rate.
  const { frame, n } = analyzer(rate, Math.min(32, 512000 / rate));
  for (let i = 0; i < columns; i++) {
    const power = frame(data, Math.floor(((i + 0.5) * data.length) / columns));
    for (let band = 0; band < bands; band++) {
      const a = Math.floor((band * n) / (2 * bands)),
        b = Math.floor(((band + 1) * n) / (2 * bands));
      let p = power[a];
      for (let k = a + 1; k < b; k++) p = Math.max(p, power[k]);
      spec[i * bands + band] = Math.max(0, Math.min(255, Math.round(240 + 20 * Math.log10(p))));
    }
  }
  return bytes;
}
