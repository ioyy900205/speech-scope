import { connect } from "./host.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSync } from "esbuild";
async function bundle(entry) {
  const code = buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm" })
    .outputFiles[0].text;
  return import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
}
const { analyzer, stats, peakGain } = await bundle("client/dsp.ts");
const { pack, unpack, readPreview, previewBytes, AudioCache } = await bundle("shared/preview.ts");
for (const [width, values] of [
  [2, [-1, 0, 1 / 32768, 32767 / 32768]],
  [4, [-0, 0.001, 1, 1.5]],
]) {
  const x = new Float32Array(values);
  const encoded = pack(x);
  assert.equal(encoded[0], width);
  assert.deepEqual(unpack(Buffer.concat([Buffer.alloc(3), encoded]).subarray(3), x.length), x);
  assert.throws(() => unpack(encoded, x.length - 1));
}
const cache = new AudioCache(8);
for (const id of ["a", "b"]) cache.put(id, new Float32Array([1]));
assert(cache.get("a"));
cache.put("c", new Float32Array([2]));
assert.equal(cache.get("b"), undefined);
assert(cache.get("a") && cache.get("c"));
const c = await connect(),
  dir = await mkdtemp(join(tmpdir(), "speech-check-"));
const rpc = (method, input) => c.invokePluginRpc("speech-scope", "audio." + method, input);
async function verifyBlocks(input, x) {
  const bytes = await rpc("preview", input);
  assert.equal(bytes.byteLength, previewBytes);
  const p = readPreview(bytes);
  assert.equal(p.count, x.length);
  assert.equal(
    p.peak,
    x.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0),
  );
  assert(p.spectrum.some((v) => v > 0));
  const split = Math.floor(x.length * 0.43);
  for (const [offset, length] of [
    [split, x.length - split],
    [0, split],
  ]) {
    const encoded = await rpc("chunk", { ...input, offset, length });
    assert.deepEqual(unpack(encoded, length), x.slice(offset, offset + length));
  }
}
try {
  for (const [ext, rate, channels, options = []] of [
    ["wav", 8000, 1],
    ["wav", 16000, 4, ["-c:a", "pcm_s24le"]],
    ["wav", 48000, 8, ["-c:a", "pcm_f32le"]],
    ["wav", 96000, 16],
    ["flac", 44100, 2],
    ["mp3", 22050, 1],
    ["m4a", 48000, 2],
    ["aac", 32000, 1],
    ["ogg", 16000, 1],
    ["opus", 48000, 2],
    ["aiff", 16000, 2],
    ["pcm", 24000, 3, ["-f", "s16le"]],
    ["raw", 16000, 2, ["-f", "f32le"]],
  ]) {
    const path = join(dir, "测试 音频 " + rate + "." + ext);
    const raw = ext === "pcm" || ext === "raw" ? { rate, channels, encoding: options[1] } : undefined;
    const expr = Array.from(
      { length: channels },
      (_, i) => "0.5*sin(" + 2 * Math.PI * (500 + 250 * i) + "*t)",
    ).join("|");
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "aevalsrc=" + expr + ":s=" + rate + ":d=1.2",
      ...options,
      path,
    ]);
    const info = await rpc("open", { path, raw });
    assert.equal(info.rate, rate);
    assert.equal(info.channels, channels);
    assert(Math.abs(info.duration - 1.2) < 0.2);
    const input = { path, raw, stamp: info.stamp, start: 0.25, channel: channels - 1, count: rate / 2 };
    const load = async (input) => {
      const bytes = await rpc("samples", input);
      return new Float32Array(new Uint8Array(bytes).buffer);
    };
    const x = await load(input);
    assert.equal(x.length, rate / 2);
    await verifyBlocks(input, x);
    const fft = analyzer(rate, 32),
      power = fft.frame(x, rate / 4).slice(0, fft.n / 2);
    const freq = (power.indexOf(Math.max(...power)) * rate) / fft.n;
    assert(Math.abs(freq - (500 + 250 * (channels - 1))) < 32);
    const { rms } = stats(x, 0, x.length);
    assert(Math.abs(rms + 9.031) < 1, ext + " " + rms);
    if (channels > 1) {
      const m = await rpc("measure", {
        path,
        raw,
        stamp: info.stamp,
        start: input.start,
        count: input.count,
        reference: 0,
        frequency: 1000,
        lagMs: 5,
      });
      assert.equal(m.count, x.length);
      assert.equal(m.rows.length, channels);
      const expected = x.reduce((s, v) => s + v * v, 0);
      assert(Math.abs(m.rows.at(-1).energy / expected - 1) < 1e-5, ext);
    }
    if (ext === "wav") {
      const onBin = Math.abs(freq - (500 + 250 * (channels - 1))) < 0.01;
      assert(Math.abs(10 * Math.log10(Math.max(...power)) + 6.021) < (onBin ? 0.02 : 1.45));
      const avg = await load({ ...input, channel: -1 });
      await verifyBlocks({ ...input, channel: -1 }, avg);
      const tail = { ...input, start: 1.1 };
      const short = await load(tail);
      assert(short.length < input.count);
      await verifyBlocks(tail, short);
      await assert.rejects(rpc("chunk", { ...tail, offset: short.length, length: 1 }));
      await assert.rejects(rpc("chunk", { ...input, stamp: "wrong", offset: 0, length: 1 }));
      assert(Math.abs(stats(avg, 0, avg.length).rms - rms + 10 * Math.log10(channels)) < 0.05);
      assert(Math.abs(peakGain(x) - 5.02) < 0.05);
      const next = await load({ ...input, start: 0.5 });
      assert.deepEqual(x.slice(rate / 4), next.slice(0, rate / 4));
    }
    console.log(ext, rate, channels + "ch", freq.toFixed(2) + "Hz", rms.toFixed(2) + "dBFS");
  }
  const folder = await rpc("open", { path: dir, query: "wav" });
  assert.equal(folder.total, 4);
  await assert.rejects(rpc("open", { path: join(dir, "测试 音频 24000.pcm") }));
  await assert.rejects(rpc("open", { path: "https://example.invalid/x.wav" }));
  const path = join(dir, folder.entries[0].name);
  const file = await rpc("open", { path });
  await assert.rejects(
    rpc("samples", { path, channel: file.channels, start: 0, count: 1, stamp: file.stamp }),
  );
  await assert.rejects(rpc("samples", { path, channel: 0, start: 0, count: 1, stamp: "wrong" }));
  console.log("All audio checks passed");
} finally {
  await rm(dir, { recursive: true, force: true });
  await c.close();
}
