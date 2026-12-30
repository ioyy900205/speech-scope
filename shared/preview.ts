// Binary preview layout: sample count, segment peak, min/max pairs and
// column-major spectral levels (low frequency first, 0.5 dB per step).
export const columns = 320,
  bands = 48,
  bins = 640;
export const previewBytes = 8 + bins * 8 + columns * bands;
export type Preview = {
  count: number;
  peak: number;
  envelope: Float32Array;
  spectrum: Uint8Array;
};
export function readPreview(bytes: Uint8Array): Preview {
  if (bytes.byteLength !== previewBytes) throw new Error("Invalid preview size");
  const buffer = new Uint8Array(bytes).buffer;
  return {
    count: new Uint32Array(buffer, 0, 1)[0],
    peak: new Float32Array(buffer, 4, 1)[0],
    envelope: new Float32Array(buffer, 8, bins * 2),
    spectrum: new Uint8Array(buffer, 8 + bins * 8),
  };
}

// Only encode as signed PCM16 when every sample survives the round trip.
export function pack(data: Float32Array) {
  const compact = data.every(
    (v) => v >= -1 && v < 1 && Number.isInteger(v * 32768) && !Object.is(v, -0),
  );
  const bytes = new Uint8Array(4 + data.length * (compact ? 2 : 4));
  bytes[0] = compact ? 2 : 4;
  if (compact) {
    const out = new Int16Array(bytes.buffer, 4);
    for (let i = 0; i < data.length; i++) out[i] = data[i] * 32768;
  } else new Float32Array(bytes.buffer, 4).set(data);
  return bytes;
}
export function unpack(bytes: Uint8Array, length: number) {
  const width = bytes[0];
  if ((width !== 2 && width !== 4) || bytes.byteLength !== 4 + width * length)
    throw new Error("Invalid PCM block");
  const payload = new Uint8Array(bytes.subarray(4)).buffer;
  return width === 4
    ? new Float32Array(payload)
    : Float32Array.from(new Int16Array(payload), (n) => n / 32768);
}

// Shared byte-budgeted LRU. Never persist audio on disk.
export class AudioCache {
  private entries = new Map<string, Float32Array>();
  private size = 0;
  constructor(private budget: number) {}
  get(key: string) {
    const data = this.entries.get(key);
    if (data) {
      this.entries.delete(key);
      this.entries.set(key, data);
    }
    return data;
  }
  put(key: string, data: Float32Array) {
    const previous = this.entries.get(key);
    if (previous) {
      this.size -= previous.buffer.byteLength;
      this.entries.delete(key);
    }
    if (!data.length) return;
    this.entries.set(key, data);
    this.size += data.buffer.byteLength;
    while (this.size > this.budget || this.entries.size > 128) {
      const [id, old] = this.entries.entries().next().value!;
      this.entries.delete(id);
      this.size -= old.buffer.byteLength;
    }
  }
}
