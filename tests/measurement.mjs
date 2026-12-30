import { buildSync } from "esbuild";
import assert from "node:assert/strict";
const code = buildSync({
  entryPoints: ["server/measurement.ts"],
  bundle: true,
  write: false,
  format: "esm",
}).outputFiles[0].text;
const { measurement } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
let seed = 98;
function noise() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32 - 0.5;
}
function analyze(rate, signals, ref = 0, ms = 5, freq = 1000, count = Math.floor(0.56 * rate)) {
  const analysis = measurement(rate, signals.length, ref, ms, freq, count);
  const x = Float32Array.from({ length: count * signals.length }, (_, i) =>
    signals[i % signals.length](Math.floor(i / signals.length)),
  );
  const cut = signals.length * 57;
  analysis.push(x.subarray(0, cut));
  analysis.push(x.subarray(cut));
  return analysis.result().rows;
}
for (const rate of [8000, 16000, 44100, 48000, 96000]) {
  const x = Float32Array.from({ length: rate }, noise);
  const r = analyze(rate, [
    (i) => x[i + 10],
    (i) => x[i + 15] * 0.4,
    (i) => -x[i + 2] * 1.5,
    (i) => x[i + 10] + noise() * 0.15,
  ]);
  console.log(
    rate,
    r.map((v) => [v.status, v.lead?.toFixed(2), v.phase?.toFixed(1)]),
  );
  assert.deepEqual(
    r.map((v) => Math.round(v.lead || 0) || 0),
    [0, 5, -8, 0],
  );
  assert(r[2].inverted && !r[1].inverted);
  assert.equal(r[2].energy, Math.max(...r.map((v) => v.energy)));
  assert.equal(r[3].status, "ok");
  assert.equal(analyze(rate, [noise, noise])[1].lead, null);
  const f = (i) => Math.sin((2 * Math.PI * 1000 * i) / rate);
  const t = analyze(rate, [f, (i) => Math.cos((2 * Math.PI * 1000 * i) / rate)]);
  assert(Math.abs(t[1].phase - 90) < 0.2);
  assert.equal(t[1].lead, null);
  assert.equal(analyze(rate, [(i) => 0, noise])[1].status, "noReference");
  assert.equal(analyze(rate, [noise, (i) => 0])[1].status, "silent");
  assert.equal(analyze(rate, [noise, noise], 0, 5, 1000, 60)[1].status, "short");
}
const x = Float32Array.from({ length: 16000 }, noise);
const a = (i) => x[i],
  b = (i) => x[i + 16];
assert.equal(analyze(16000, [a, b], 0, 1)[1].status, "boundary");
assert.equal(analyze(16000, [a, b], 1)[0].lead.toFixed(2), "-16.00");
assert.equal(analyze(16000, [a, a])[1].energy, analyze(16000, [a, a])[0].energy);
for (let i = 0; i < 40; i++) assert.equal(analyze(8000, [noise, noise], 0, 5, 1000, 80)[1].lead, null);
// A deterministic broadband waveform with a known fractional advance.
const phases = Array.from({ length: 120 }, () => noise() * Math.PI * 2);
const band = (t) =>
  phases.reduce((v, p, k) => v + Math.sin(p + (2 * Math.PI * (k + 1) * 59 * t) / 16000), 0) / 120;
const fractional = analyze(16000, [band, (i) => band(i + 3.35)])[1];
assert(Math.abs(fractional.lead - 3.35) < 0.04);
console.log("Measurement tests passed");
