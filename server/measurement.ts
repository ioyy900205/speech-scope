import { fft } from "../shared/fft";
import type { Measurement } from "../shared/audio";

type Row = Measurement["rows"][number];
type Spectrum = { real: Float64Array; imag: Float64Array; power: Float64Array };

// Welch cross-spectra: X_channel * conj(X_ref). A time advance has positive
// phase slope. A forward transform of this cross-spectrum peaks at positive lead.
export function measurement(
  rate: number,
  channels: number,
  reference: number,
  lagMs: number,
  frequency: number,
  count: number,
) {
  const length = Math.min(count, Math.ceil(rate * Math.max(0.064, (4 * lagMs) / 1000)));
  const hop = Math.max(1, Math.floor(length / 2));
  const limit = Math.min(Math.ceil((rate * lagMs) / 1000), Math.floor(length / 4));
  const n = 2 ** Math.ceil(Math.log2(Math.max(4, length + limit + 2)));
  const bins = n / 2;
  const phaseBin = Math.max(1, Math.min(bins - 1, Math.round((frequency * n) / rate)));
  const { re, im, rev, run } = fft(n);
  const refRe = new Float64Array(bins),
    refIm = new Float64Array(bins);
  const spectra: Spectrum[] = Array.from({ length: channels }, () => ({
    real: new Float64Array(bins),
    imag: new Float64Array(bins),
    power: new Float64Array(bins),
  }));
  const energy = new Float64Array(channels);
  const hann = Float64Array.from({ length }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
  const window = new Float32Array(length * channels);
  let used = 0,
    total = 0,
    frames = 0;
  function frame() {
    frames++;
    const size = used / channels;
    // Taper the last partial frame too. A hard cut would spread a pure tone across bins.
    if (size < length)
      for (let i = 0; i < size; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
    for (let j = 0; j < channels; j++) {
      const ch = (reference + j) % channels;
      let mean = 0;
      for (let i = 0; i < size; i++) mean += window[i * channels + ch];
      mean /= size;
      re.fill(0);
      im.fill(0);
      for (let i = 0; i < size; i++) re[rev[i]] = (window[i * channels + ch] - mean) * hann[i];
      run();
      if (ch === reference) {
        refRe.set(re.subarray(0, bins));
        refIm.set(im.subarray(0, bins));
      }
      const { real, imag, power } = spectra[ch];
      for (let k = 1; k < bins; k++) {
        power[k] += re[k] * re[k] + im[k] * im[k];
        real[k] += re[k] * refRe[k] + im[k] * refIm[k];
        imag[k] += im[k] * refRe[k] - re[k] * refIm[k];
      }
    }
  }
  function push(data: Float32Array) {
    for (let i = 0; i < data.length; i++) {
      const ch = used % channels;
      const v = Number.isFinite(data[i]) ? data[i] : 0;
      energy[ch] += v * v;
      window[used++] = v;
      if (used === window.length) {
        frame();
        window.copyWithin(0, hop * channels);
        used -= hop * channels;
      }
    }
    total += data.length / channels;
  }
  const raw = (i: number) => Math.abs(re[(n + i) % n]);
  function result(): Measurement {
    if (total && (!frames || used > (length - hop) * channels)) {
      window.fill(0, used);
      frame();
    }
    const minFrames = Math.max(32, Math.ceil(0.01 * rate));
    const powers = spectra.map((s) => s.power.reduce((a, b) => Math.max(a, b), 0));
    const quiet = (ch: number) => !(powers[ch] > 0) || energy[ch] <= total * 1e-12;
    const ref = spectra[reference];
    const rows = spectra.map(({ real, imag, power }, ch): Row => {
      const row: Row = { energy: energy[ch], lead: null, phase: null, inverted: false, status: "weak" };
      if (total < minFrames) return { ...row, status: "short" };
      if (quiet(ch)) return { ...row, status: "silent" };
      if (quiet(reference)) return { ...row, status: "noReference" };
      if (ch === reference) return { ...row, status: "reference", lead: 0, phase: 0 };
      const coherence = (k: number) =>
        (real[k] ** 2 + imag[k] ** 2) / (power[k] * ref.power[k] || Infinity);
      if (
        coherence(phaseBin) >= 0.5 &&
        power[phaseBin] > powers[ch] * 1e-6 &&
        ref.power[phaseBin] > powers[reference] * 1e-6
      ) {
        row.phase = (Math.atan2(imag[phaseBin], real[phaseBin]) * 180) / Math.PI;
      }
      // Coherence-weighted GCC-PHAT. Reject bins dominated by numerical leakage.
      re.fill(0);
      im.fill(0);
      refRe.fill(0);
      refIm.fill(0);
      let weight = 0,
        occupied = 0,
        strong = 0,
        top = 0;
      for (let k = Math.ceil((60 * n) / rate); k < bins; k++) {
        if (power[k] < powers[ch] * 1e-6 || ref.power[k] < powers[reference] * 1e-6) continue;
        const mag = Math.hypot(real[k], imag[k]);
        if (!mag) continue;
        occupied++;
        if (power[k] > powers[ch] * 0.001 && ref.power[k] > powers[reference] * 0.001) strong++;
        top = k;
        const w = Math.min(1, coherence(k));
        weight += w;
        re[rev[k]] = refRe[k] = (real[k] * w) / mag;
        im[rev[k]] = refIm[k] = (imag[k] * w) / mag;
      }
      if ((occupied * rate) / n < 300 || occupied < 8 || (strong * rate) / n < 150)
        return { ...row, status: "narrow" };
      if (weight / occupied < 0.1) return row;
      run();
      let peak = 0;
      for (let i = -limit; i <= limit; i++) if (raw(i) > raw(peak)) peak = i;
      const height = raw(peak);
      // With a single frame, coherence alone is always 1. Require a stronger
      // peak when the selection has few independent time-frequency samples.
      const support = (occupied * total) / n;
      if (height / weight < Math.max(0.22, Math.min(0.8, 4.5 / Math.sqrt(support)))) return row;
      if (Math.abs(peak) === limit) return { ...row, status: "boundary" };
      const radius = Math.max(1, Math.ceil(n / (2 * top)));
      for (let i = -limit; i <= limit; i++) {
        if (Math.abs(i - peak) > radius && raw(i) > 0.84 * height)
          return { ...row, status: "ambiguous" };
      }
      // Refine the signed peak of the continuous correlation. Interpolating
      // absolute sample values biases fractional delays towards integer lags.
      const inverted = re[(n + peak) % n] < 0;
      let lead = peak;
      for (let j = 0; j < 3; j++) {
        let slope = 0,
          curvature = 0;
        for (let k = 1; k <= top; k++) {
          const w = (2 * Math.PI * k) / n;
          const c = Math.cos(w * lead),
            s = Math.sin(w * lead);
          slope += w * (refIm[k] * c - refRe[k] * s);
          curvature -= w * w * (refRe[k] * c + refIm[k] * s);
        }
        if (inverted ? curvature <= 0 : curvature >= 0) break;
        const step = slope / curvature;
        lead = Math.max(peak - 0.5, Math.min(peak + 0.5, lead - step));
        if (Math.abs(step) < 0.0001) break;
      }
      return { ...row, status: "ok", lead, inverted };
    });
    return { rows, count: total, maxLag: limit, frequency: (phaseBin * rate) / n };
  }
  return { push, result };
}
