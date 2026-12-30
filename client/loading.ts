import { useEffect, useRef, useState } from "react";
import type { RpcInput } from "@getpaseo/plugin";
import {
  blockSamples,
  type AudioInfo,
  type samplesRpc,
  type previewRpc,
  type chunkRpc,
} from "../shared/audio";
import { AudioCache, readPreview, unpack, type Preview } from "../shared/preview";
import type { Span } from "./plot";
import { clamp, db, peakGain } from "./dsp";

export type AudioSource = {
  host: string;
  samples: (input: RpcInput<typeof samplesRpc>) => Promise<Uint8Array>;
  preview: (input: RpcInput<typeof previewRpc>) => Promise<Uint8Array>;
  chunk: (input: RpcInput<typeof chunkRpc>) => Promise<Uint8Array>;
};
export type AudioState = {
  key: string;
  data?: Float32Array;
  preview?: Preview;
  loaded?: Uint8Array;
  progress?: number;
  error?: string;
};
const cache = new AudioCache(64 * 1024 * 1024);
const chunkSize = 96000;

// Limit outstanding RPCs across tracks, and let new previews jump the queue.
const waiting: { priority: number; resolve: () => void }[] = [];
let running = 0;
async function request<T>(priority: number, load: () => Promise<T>): Promise<T> {
  if (running < 4) running++;
  else
    await new Promise<void>((resolve) => {
      waiting.push({ resolve, priority });
      waiting.sort((a, b) => b.priority - a.priority);
    });
  try {
    return await load();
  } finally {
    const next = waiting.shift();
    if (next) next.resolve();
    else running--;
  }
}

export function gainFor(state: AudioState | undefined, target = -1, silence = 0) {
  if (!state?.data) return silence;
  if (!state.preview) return peakGain(state.data, target, silence);
  const peak = state.preview.peak;
  return peak > 0 ? clamp(target - db(peak), -100, 60) : silence;
}

// The backing array can contain holes. Never read them as silence or use
// the preview for measurements, sample-level inspection or playback.
export function ready(state: AudioState | undefined, rate: number, range: Span | null, padding = 0) {
  if (!state?.data) return false;
  if (!state.loaded) return true;
  if (!range) return false;
  const a = Math.max(0, Math.floor(range[0] * rate) - padding);
  const b = Math.min(state.data.length, Math.ceil(range[1] * rate) + padding);
  for (let i = Math.floor(a / chunkSize); i * chunkSize < b; i++) if (!state.loaded[i]) return false;
  return true;
}

export function useAudio(
  t: AudioInfo & { channel: number },
  page: number,
  span: number,
  source: AudioSource,
  selection: Span | null,
  view: Span,
  windowMs: number,
) {
  const [state, set] = useState<AudioState>();
  const count = page >= t.duration ? 0 : Math.max(0, Math.round(span * t.rate));
  const params = { path: t.path, raw: t.raw, stamp: t.stamp, start: page, count, channel: t.channel };
  const key = JSON.stringify([source.host, params]);
  const latest = useRef({ source, selection, view, windowMs });
  latest.current = { source, selection, view, windowMs };
  useEffect(() => {
    let cancelled = false;
    const done = (data: Float32Array) => {
      if (cancelled) return;
      cache.put(key, data);
      set({ key, data });
    };
    async function direct() {
      // Small clips skip the extra round trip. This also supports older hosts.
      const result = new Float32Array(count);
      let got = 0;
      while (got < count && !cancelled) {
        const size = Math.min(blockSamples, count - got);
        const bytes = await request(1, async () =>
          cancelled
            ? null
            : latest.current.source.samples({ ...params, start: page + got / t.rate, count: size }),
        );
        if (!bytes || cancelled) return;
        const block = new Float32Array(new Uint8Array(bytes).buffer);
        result.set(block, got);
        got += block.length;
        if (block.length < size || page + got / t.rate >= t.duration) break;
        set({ key, progress: got / count });
      }
      for (let i = 0; i < got; i++) if (!Number.isFinite(result[i])) result[i] = 0;
      done(result.subarray(0, got));
    }
    async function load() {
      const cached = cache.get(key);
      if (cached) {
        set({ key, data: cached });
        return;
      }
      if (count <= 48000) return direct();
      let preview: Preview;
      try {
        const bytes = await request(3, async () =>
          cancelled ? null : latest.current.source.preview(params),
        );
        if (cancelled || !bytes) return;
        preview = readPreview(bytes);
        if (preview.count > count) throw new Error("Bad preview length");
      } catch {
        if (!cancelled) return direct();
        return;
      }
      const data = new Float32Array(preview.count);
      if (!data.length) {
        done(data);
        return;
      }
      const blocks = Math.ceil(data.length / chunkSize);
      const loaded = new Uint8Array(blocks);
      set({ key, data, preview, loaded: loaded.slice(), progress: 0 });
      let received = 0;
      while (received < data.length && !cancelled) {
        // Finish active segments before starting more background transfers so
        // large arrays don't evict every segment between successive requests.
        const priority =
          latest.current.selection && !ready({ key, data, loaded }, t.rate, latest.current.selection, 2)
            ? 3
            : received
              ? 2
              : 1;
        const result = await request(priority, async () => {
          if (cancelled) return;
          const { selection, view, windowMs, source } = latest.current;
          const next = (range: Span, pad = 0) => {
            const a = Math.max(0, Math.floor(((range[0] - pad) * t.rate) / chunkSize));
            const b = Math.min(blocks, Math.ceil(((range[1] + pad) * t.rate) / chunkSize));
            for (let i = a; i < b; i++) if (!loaded[i]) return i;
          };
          const index =
            (selection ? next(selection, 2 / t.rate) : undefined) ??
            next(view, windowMs / 2000 + 2 / t.rate) ??
            loaded.indexOf(0);
          const offset = index * chunkSize,
            length = Math.min(chunkSize, data.length - offset);
          const bytes = await source.chunk({ ...params, offset, length });
          return { index, offset, pcm: unpack(bytes, length) };
        });
        if (!result || cancelled) return;
        data.set(result.pcm, result.offset);
        loaded[result.index] = 1;
        received += result.pcm.length;
        if (received < data.length)
          set({ key, data, preview, loaded: loaded.slice(), progress: received / data.length });
      }
      done(data);
    }
    load().catch((e) => {
      if (!cancelled) set({ key, error: e instanceof Error ? e.message : String(e) });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return state?.key === key ? state : undefined;
}
