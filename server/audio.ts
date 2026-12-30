import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat, readdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, isAbsolute, join } from "node:path";
import { extensions, isRaw, type Raw, type AudioInfo, type Listing } from "../shared/audio";

class AudioError extends Error {
  constructor(
    message: string,
    readonly zh: string,
  ) {
    super(message);
  }
}
export function localized<I extends { path: string; language?: "en" | "zh" }, O>(
  handler: (input: I) => Promise<O>,
) {
  return async (input: I & { language?: "en" | "zh" }) => {
    try {
      return await handler(input);
    } catch (error) {
      if (error instanceof AudioError && input.language === "zh") throw new Error(error.zh);
      throw error;
    }
  };
}
const execute = promisify(execFile);
const valid = (name: string) => extensions.includes(extname(name).slice(1).toLowerCase());
const collator = new Intl.Collator("zh", { numeric: true });
const formats = "wav,w64,flac,mp3,mov,ogg,aac,aiff,caf,asf,amr,matroska,ac3,au,nistsphere,wv,ape";
function args(file: string, raw?: Raw) {
  const base = ["-v", "error", "-protocol_whitelist", "file", "-threads", "1"];
  if (!isRaw(file)) return [...base, "-format_whitelist", formats];
  if (!raw)
    throw new AudioError(
      "Specify the encoding, sample rate and channel count for raw PCM.",
      "请指定裸 PCM 的编码、采样率和通道数。",
    );
  return [...base, "-f", raw.encoding, "-ar", String(raw.rate), "-ac", String(raw.channels)];
}
async function locate(input: string) {
  const name = input === "~" || input.startsWith("~/") ? join(homedir(), input.slice(1)) : input;
  if (!isAbsolute(name))
    throw new AudioError("Use an absolute path on the host.", "需要服务器绝对路径。");
  const path = await realpath(name);
  const info = await stat(path);
  if (!info.isDirectory() && (!info.isFile() || !valid(path) || !info.size))
    throw new AudioError("Choose a supported, non-empty audio file.", "请选择非空的音频文件。");
  return { path, dir: info.isDirectory(), stamp: [info.ino, info.size, info.mtimeMs].join("/") };
}
async function media(tool: "ffprobe" | "ffmpeg", params: string[]) {
  try {
    const result = await execute(tool, params, {
      timeout: 20000,
      killSignal: "SIGKILL",
      encoding: "buffer",
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, OPENBLAS_NUM_THREADS: "1" },
    });
    return result.stdout;
  } catch (e) {
    const error = e as { code?: string; killed?: boolean; stderr?: Buffer };
    if (error.code === "ENOENT")
      throw new AudioError("Missing host tool: " + tool, "服务器缺少 " + tool);
    if (error.killed)
      throw new AudioError(
        "Decoding timed out. Check the recording and try again.",
        "解码超时，请缩短分析区间或检查文件。",
      );
    const detail = error.stderr?.toString().slice(-300) ?? "";
    throw new AudioError(
      tool + " could not read the audio. " + detail,
      tool + " 无法读取音频。" + detail,
    );
  }
}
export async function open({
  path: input,
  raw,
  query = "",
  offset = 0,
}: {
  path: string;
  raw?: Raw;
  query?: string;
  offset?: number;
}): Promise<AudioInfo | Listing> {
  const { path, dir, stamp } = await locate(input);
  if (dir) {
    const search = query.toLowerCase();
    const files = await readdir(path, { withFileTypes: true });
    const entries = files
      .filter(
        (f) =>
          !f.name.startsWith(".") &&
          f.name.toLowerCase().includes(search) &&
          (f.isDirectory() || f.isSymbolicLink() || (f.isFile() && valid(f.name))),
      )
      .map((f) => ({
        name: f.name,
        directory: f.isDirectory() || (f.isSymbolicLink() && !valid(f.name)),
      }))
      .sort((a, b) => Number(b.directory) - Number(a.directory) || collator.compare(a.name, b.name));
    return {
      kind: "directory",
      path,
      total: entries.length,
      entries: entries.slice(offset, offset + 150),
    };
  }
  return probeCached(path, raw, stamp);
}

const cache = new Map<string, AudioInfo>();
async function probeCached(path: string, raw: Raw | undefined, stamp: string): Promise<AudioInfo> {
  const key = JSON.stringify([path, stamp, raw]);
  const known = cache.get(key);
  if (known) return known;
  const info = JSON.parse(
    (
      await media("ffprobe", [
        ...args(path, raw),
        "-select_streams",
        "a:0",
        "-show_entries",
        "stream=channels,sample_rate,duration,codec_name:format=duration",
        "-of",
        "json",
        "-i",
        path,
      ])
    ).toString(),
  );
  const s = info.streams?.[0];
  const duration = Number(s?.duration) || Number(info.format?.duration);
  if (!s?.channels || !Number(s.sample_rate) || !Number.isFinite(duration) || duration <= 0)
    throw new AudioError(
      "No audio stream with a valid duration was found.",
      "找不到带有效时长的音频流。",
    );
  const result: AudioInfo = {
    kind: "audio",
    path,
    stamp,
    raw: isRaw(path) ? raw : undefined,
    rate: Number(s.sample_rate),
    channels: s.channels,
    duration,
    codec: s.codec_name,
  };
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

export async function samples(input: {
  path: string;
  raw?: Raw;
  stamp: string;
  channel: number;
  start: number;
  count: number;
}) {
  const { path, dir, stamp } = await locate(input.path);
  if (dir || stamp !== input.stamp)
    throw new AudioError("The file has changed. Reopen it to continue.", "文件已更新，请重新打开。");
  // Averages use equal coefficients even for multichannel microphone arrays.
  const info = await probeCached(path, input.raw, stamp);
  if (input.channel >= info.channels)
    throw new AudioError("The selected channel does not exist.", "所选通道不存在。");
  const filter =
    input.channel < 0
      ? "pan=mono|c0<" + Array.from({ length: info.channels }, (_, i) => "c" + i).join("+")
      : "pan=mono|c0=c" + input.channel;
  // Decode a short preroll so a seek does not discard MP3 reservoir data or AAC overlap.
  const seek = Math.max(0, Math.floor(input.start) - 2);
  const skip = Math.round((input.start - seek) * info.rate);
  const data = await media("ffmpeg", [
    "-nostdin",
    ...args(path, input.raw),
    ...(seek ? ["-ss", String(seek)] : []),
    "-i",
    path,
    "-map",
    "0:a:0",
    "-af",
    filter + ",atrim=start_sample=" + skip + ":end_sample=" + (skip + input.count),
    "-c:a",
    "pcm_f32le",
    "-f",
    "f32le",
    "pipe:1",
  ]);
  return new Uint8Array(data);
}
