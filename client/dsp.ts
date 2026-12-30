export { analyzer } from "../shared/spectrum";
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
export function peakGain(x: Float32Array, target = -1, silence = 0) {
  let peak = peaks.get(x);
  if (peak === undefined) {
    peak = 0;
    for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    peaks.set(x, peak);
  }
  return peak > 0 ? clamp(target - db(peak), -100, 60) : silence;
}
