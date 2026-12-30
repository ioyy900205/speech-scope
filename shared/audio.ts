import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const extensions =
  "wav wave w64 rf64 flac mp3 m4a aac ogg opus oga aif aiff aifc caf wma amr webm mp4 mka ac3 au sph wv ape pcm raw".split(
    " ",
  );
export const isRaw = (path: string) => /\.(pcm|raw)$/i.test(path);
export const blockSamples = 384000;
export const encodings = ["s16le", "s24le", "s32le", "f32le", "s16be", "u8"] as const;
const raw = z.object({
  encoding: z.enum(encodings),
  rate: z.number().int().min(1000).max(768000),
  channels: z.number().int().min(1).max(64),
});
export type Raw = z.infer<typeof raw>;
const path = z.string().min(1).max(8192);
const source = z.object({ path, raw: raw.optional(), language: z.enum(["en", "zh"]).optional() });
const audio = source.extend({
  kind: z.literal("audio"),
  rate: z.number(),
  channels: z.number(),
  duration: z.number(),
  codec: z.string(),
  stamp: z.string(),
});
export type AudioInfo = z.infer<typeof audio>;
const listing = z.object({
  kind: z.literal("directory"),
  path,
  total: z.number(),
  entries: z.array(z.object({ name: z.string(), directory: z.boolean() })),
});
export type Listing = z.infer<typeof listing>;
export const openRpc = defineRpc({
  name: "audio.open",
  permissions: "daemon.manage",
  input: source.extend({
    query: z.string().max(256).optional(),
    offset: z.number().int().nonnegative().optional(),
  }),
  output: z.discriminatedUnion("kind", [listing, audio]),
});
export const samplesRpc = defineRpc({
  name: "audio.samples",
  permissions: "daemon.manage",
  input: source.extend({
    stamp: z.string(),
    channel: z.number().int().min(-1).max(1023),
    start: z.number().nonnegative(),
    count: z.number().int().min(1).max(blockSamples),
  }),
  output: z.instanceof(Uint8Array),
});

const measurement = z.object({
  count: z.number(),
  frequency: z.number(),
  maxLag: z.number(),
  rows: z.array(
    z.object({
      energy: z.number(),
      lead: z.number().nullable(),
      phase: z.number().nullable(),
      inverted: z.boolean(),
      status: z.enum([
        "reference",
        "ok",
        "silent",
        "short",
        "weak",
        "ambiguous",
        "boundary",
        "narrow",
        "noReference",
      ]),
    }),
  ),
});
export type Measurement = z.infer<typeof measurement>;
export const measureRpc = defineRpc({
  name: "audio.measure",
  permissions: "daemon.manage",
  input: source.extend({
    stamp: z.string(),
    start: z.number().nonnegative(),
    count: z.number().int().min(1).max(1536000),
    reference: z.number().int().min(0).max(1023),
    lagMs: z.number().min(0.1).max(50),
    frequency: z.number().positive().max(384000),
  }),
  output: measurement,
});

// Each preview and its exact PCM blocks refer to one immutable channel segment.
const segment = source.extend({
  stamp: z.string(),
  channel: z.number().int().min(-1).max(1023),
  start: z.number().nonnegative(),
  count: z.number().int().min(1).max(1536000),
});
export const previewRpc = defineRpc({
  name: "audio.preview",
  permissions: "daemon.manage",
  input: segment,
  output: z.instanceof(Uint8Array),
});
export const chunkRpc = defineRpc({
  name: "audio.chunk",
  permissions: "daemon.manage",
  input: segment.extend({
    offset: z.number().int().nonnegative().max(1536000),
    length: z.number().int().positive().max(blockSamples),
  }),
  output: z.instanceof(Uint8Array),
});
