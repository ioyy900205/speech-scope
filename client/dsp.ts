export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const db = (x: number) => 20 * Math.log10(Math.abs(x));
export function stats(x: Float32Array, start: number, end: number) {
  let peak = 0,
    sum = 0,
    full = 0;
  const a = clamp(Math.round(start), 0, x.length),
    b = clamp(Math.round(end), 0, x.length);
  for (let i = a; i < b; i++) {
    const v = x[i];
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    if (Math.abs(v) >= 1) full++;
  }
  return {
    peak: db(peak),
    rms: db(Math.sqrt(sum / Math.max(1, b - a))),
    full,
    samples: Math.max(0, b - a),
  };
}
// Reuse the twiddles, bit reversal table and work arrays for each column of the STFT.
export function analyzer(rate: number, ms: number) {
  const length = Math.round((ms * rate) / 1000);
  const n = 2 ** Math.ceil(Math.log2(length));
  const re = new Float64Array(n),
    im = new Float64Array(n),
    rev = new Uint32Array(n);
  const cos = new Float64Array(n / 2),
    sin = new Float64Array(n / 2);
  const hann = Float64Array.from({ length }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) + (i % 2) * (n / 2);
  for (let i = 0; i < n / 2; i++) {
    sin[i] = Math.sin((-2 * Math.PI * i) / n);
    cos[i] = Math.cos((2 * Math.PI * i) / n);
  }
  function frame(x: Float32Array, center: number) {
    const offset = Math.round(center) - Math.floor(length / 2);
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < length; i++) re[rev[i]] = (x[offset + i] || 0) * hann[i];
    for (let half = 1; half < n; half *= 2) {
      const step = n / (2 * half);
      for (let base = 0; base < n; base += 2 * half)
        for (let j = 0; j < half; j++) {
          const i = base + j,
            k = i + half,
            c = cos[j * step],
            s = sin[j * step];
          const a = re[k] * c - im[k] * s,
            b = re[k] * s + im[k] * c;
          re[k] = re[i] - a;
          im[k] = im[i] - b;
          re[i] += a;
          im[i] += b;
        }
    }
    // One-sided squared amplitude, corrected for Hann coherent gain.
    const scale = (4 / length) ** 2;
    for (let i = 0; i <= n / 2; i++)
      re[i] = (re[i] ** 2 + im[i] ** 2) * scale * (i === 0 || i === n / 2 ? 0.25 : 1);
    return re;
  }
  return { n, frame };
}
const stops = [
  [9, 13, 27],
  [28, 25, 61],
  [63, 36, 107],
  [123, 44, 124],
  [198, 60, 99],
  [253, 126, 61],
  [255, 209, 100],
  [255, 252, 217],
];
export const palette = Array.from({ length: 256 }, (_, i) => {
  const t = (i / 255) * (stops.length - 1),
    k = Math.min(stops.length - 2, Math.floor(t));
  return stops[k].map((v, j) => Math.round(v + (t - k) * (stops[k + 1][j] - v)));
});
export const gradient =
  "linear-gradient(90deg," + stops.map((s) => "rgb(" + s.join(",") + ")").join(",") + ")";
export function clock(t: number, digits = 3) {
  const rounded = Number(t.toFixed(digits));
  return (
    String(Math.floor(rounded / 60)).padStart(2, "0") +
    ":" +
    (rounded % 60).toFixed(digits).padStart(2 + (digits ? digits + 1 : 0), "0")
  );
}

// Gain is per decoded segment. Neither the samples nor their absolute level readings change.
const peaks = new WeakMap<Float32Array, number>();
export function peakGain(x: Float32Array, target = -1) {
  let peak = peaks.get(x);
  if (peak === undefined) {
    peak = 0;
    for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    peaks.set(x, peak);
  }
  return peak > 0 ? clamp(target - db(peak), -100, 60) : 0;
}
