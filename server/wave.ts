import { open } from "node:fs/promises";
import type { AudioInfo } from "../shared/audio";

// Fast path for a single, uncompressed RIFF data chunk. Anything unusual
// (including RF64, extra streams, unusual sample packing) goes to FFmpeg.
type Wave = { offset: number; frames: number; width: number };
const layouts = new WeakMap<AudioInfo, Wave>();

export async function probeWave(path: string, stamp: string): Promise<AudioInfo | undefined> {
  if (!/\.wav$/i.test(path)) return;
  const file = await open(path, "r");
  try {
    const header = Buffer.alloc(4096);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    const size = (await file.stat()).size;
    if (
      header.toString("latin1", 0, 4) !== "RIFF" ||
      header.toString("latin1", 8, 12) !== "WAVE" ||
      header.readUInt32LE(4) + 8 !== size
    )
      return;
    let fmt: Buffer | undefined;
    for (let pos = 12; pos + 8 <= bytesRead;) {
      const type = header.toString("latin1", pos, pos + 4);
      const length = header.readUInt32LE(pos + 4);
      pos += 8;
      if (type === "data") {
        if (!fmt || !length || pos + length !== size) return;
        const channels = fmt.readUInt16LE(2),
          rate = fmt.readUInt32LE(4),
          bits = fmt.readUInt16LE(14);
        let tag = fmt.readUInt16LE(0);
        if (tag === 65534) {
          if (
            fmt.length !== 40 ||
            fmt.readUInt16LE(16) !== 22 ||
            fmt.readUInt16LE(18) !== bits ||
            fmt.toString("hex", 26) !== "000000001000800000aa00389b71"
          )
            return;
          tag = fmt.readUInt16LE(24);
        } else if (fmt.length !== 16 && !(fmt.length === 18 && fmt.readUInt16LE(16) === 0)) return;
        const width = bits / 8,
          stride = channels * width;
        if (
          !((tag === 1 && bits === 16) || (tag === 3 && bits === 32)) ||
          !channels ||
          channels > 64 ||
          rate < 1000 ||
          rate > 768000 ||
          fmt.readUInt16LE(12) !== stride ||
          fmt.readUInt32LE(8) !== rate * stride ||
          length % stride
        )
          return;
        const frames = length / stride;
        const info: AudioInfo = {
          kind: "audio",
          path,
          stamp,
          rate,
          channels,
          duration: frames / rate,
          codec: tag === 1 ? "pcm_s16le" : "pcm_f32le",
        };
        layouts.set(info, { offset: pos, frames, width });
        return info;
      }
      if (type === "fmt ") {
        if (fmt || length < 16 || pos + length > bytesRead) return;
        fmt = header.subarray(pos, pos + length);
      } else if (!["JUNK", "fact", "LIST", "bext"].includes(type)) return;
      pos += length + (length % 2);
    }
  } finally {
    await file.close();
  }
}

// Concurrent channel previews share one bounded read of the interleaved samples.
const pending = new Map<string, Promise<Buffer>>();
async function readFrames(path: string, position: number, length: number) {
  const file = await open(path, "r");
  try {
    const buf = Buffer.allocUnsafe(length);
    for (let got = 0; got < length;) {
      const { bytesRead } = await file.read(buf, got, length - got, position + got);
      if (!bytesRead) throw new Error("Incomplete WAV data");
      got += bytesRead;
    }
    return buf;
  } finally {
    await file.close();
  }
}

export async function waveChannel(info: AudioInfo, start: number, count: number, channel: number) {
  const wave = layouts.get(info);
  if (!wave || channel < 0) return;
  const first = Math.round(start * info.rate);
  const frames = Math.min(count, wave.frames - first);
  if (frames <= 0) return new Float32Array();
  const stride = info.channels * wave.width,
    length = frames * stride;
  if (length > 32 * 1024 * 1024) return;
  const position = wave.offset + first * stride;
  const key = JSON.stringify([info.path, info.stamp, position, length]);
  let read = pending.get(key);
  if (!read) {
    read = readFrames(info.path, position, length).finally(() => pending.delete(key));
    pending.set(key, read);
  }
  const bytes = await read;
  const data = new Float32Array(frames);
  // Linux and macOS hosts supported by Paseo use little-endian samples.
  const channels = info.channels;
  if (wave.width === 2) {
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, frames * channels);
    for (let i = 0, pos = channel; i < frames; i++, pos += channels) data[i] = pcm[pos] / 32768;
  } else {
    const pcm = new Float32Array(bytes.buffer, bytes.byteOffset, frames * channels);
    for (let i = 0, pos = channel; i < frames; i++, pos += channels) {
      const sample = pcm[pos];
      data[i] = Number.isFinite(sample) ? sample : 0;
    }
  }
  return data;
}
