import { fft } from "./fft";
// Reuse the twiddles, bit reversal table and work arrays for each column of the STFT.
export function analyzer(rate: number, ms: number) {
  const length = Math.round((ms * rate) / 1000);
  const n = 2 ** Math.ceil(Math.log2(length));
  const { re, im, rev, run } = fft(n);
  const hann = Float64Array.from({ length }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
  function frame(x: Float32Array, center: number) {
    const offset = Math.round(center) - Math.floor(length / 2);
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < length; i++) re[rev[i]] = (x[offset + i] || 0) * hann[i];
    run();
    // One-sided squared amplitude, corrected for Hann coherent gain.
    const scale = (4 / length) ** 2;
    for (let i = 0; i <= n / 2; i++)
      re[i] = (re[i] ** 2 + im[i] ** 2) * scale * (i === 0 || i === n / 2 ? 0.25 : 1);
    return re;
  }
  return { n, frame };
}
