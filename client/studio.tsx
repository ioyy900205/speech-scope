import { useEffect, useRef, useState, useMemo } from "react";
import type { RpcInput } from "@getpaseo/plugin";
import {
  openRpc,
  samplesRpc,
  blockSamples,
  encodings,
  isRaw,
  type Raw,
  type Listing,
  type AudioInfo,
} from "../shared/audio";
import { Player } from "./player";
import { clamp, clock, gradient, stats, peakGain } from "./dsp";
import { Plot, type Span } from "./plot";
import { css } from "./style";

type Props = {
  root: string;
  initial?: string;
  open: (i: RpcInput<typeof openRpc>) => Promise<AudioInfo | Listing>;
  samples: (i: RpcInput<typeof samplesRpc>) => Promise<Uint8Array>;
};
type Track = AudioInfo & { id: number; group: number; channel: number };
const name = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const join = (p: string, f: string) => p.replace(/\/$/, "") + "/" + f;
const colors = ["#55e2c3", "#72b9ff", "#f6b964", "#cf9dfb", "#f689a2", "#96d86b"];
const defaultChannels = 4;
const label = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
const trackColor = (i: number) => colors[i % colors.length];

// Bound concurrent FFmpeg requests when a large microphone array is expanded.
const waiting: Array<() => void> = [];
let running = 0;
async function decode(load: () => Promise<void>) {
  if (running >= 4) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    await load();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function Levels({ x, rate, range: [start, end] }: { x: Float32Array; rate: number; range: Span }) {
  const values = useMemo(() => stats(x, start * rate, end * rate), [x, rate, start, end]);
  const db = (v: number) => (isFinite(v) ? v.toFixed(1) : "−∞");
  return (
    <div className="ss-row levels">
      {values.samples ? (
        <>
          <span>
            峰值 <b>{db(values.peak)}</b>
          </span>
          <span>
            RMS <b>{db(values.rms)}</b> dBFS
          </span>
          <span title="绝对值 ≥ 1 的样本数，不能单独作为削波判定" className={values.full ? "warn" : ""}>
            满幅 {values.full}
          </span>
          <span>{values.samples.toLocaleString()} 点</span>
        </>
      ) : (
        "此区间无音频"
      )}
    </div>
  );
}
function useAudio(t: Track, page: number, span: number, samples: Props["samples"]) {
  const [state, set] = useState<{
    key: string;
    data?: Float32Array;
    error?: string;
    progress?: number;
  }>();
  const key = [t.id, t.channel, page, span].join("-");
  const rpc = useRef(samples);
  rpc.current = samples;
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (cancelled) return;
      // Container durations can be estimates. Let the decoder determine the last sample.
      const size = page >= t.duration ? 0 : Math.max(0, Math.round(span * t.rate));
      const result = new Float32Array(size);
      let got = 0;
      while (got < size) {
        const count = Math.min(blockSamples, size - got);
        const bytes = await rpc.current({
          path: t.path,
          raw: t.raw,
          stamp: t.stamp,
          start: page + got / t.rate,
          count,
          channel: t.channel,
        });
        if (cancelled) return;
        const block = new Float32Array(new Uint8Array(bytes).buffer);
        result.set(block, got);
        got += block.length;
        if (block.length < count || page + got / t.rate >= t.duration) break;
        set({ key, progress: got / size });
      }
      for (let i = 0; i < got; i++) if (!Number.isFinite(result[i])) result[i] = 0;
      if (!cancelled) set({ key, data: result.subarray(0, got) });
    }
    decode(load).catch((e) => {
      if (!cancelled) set({ key, error: msg(e) });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return state?.key === key ? state : undefined;
}
type StripProps = {
  compact: boolean;
  toggleChannels?: () => void;
  all: boolean;
  auto: boolean;
  track: Track;
  index: number;
  active: boolean;
  page: number;
  span: number;
  cursor: number;
  view: Span;
  selection: Span | null;
  mode: string;
  windowMs: number;
  floor: number;
  maxHz: number;
  samples: Props["samples"];
  register: (k: number, x?: Float32Array) => void;
  activate: () => void;
  remove: () => void;
  change: (ch: number) => void;
  duplicate: () => void;
  pick: (t: number, s: Span | null) => void;
};
function Strip(p: StripProps) {
  const t = p.track,
    color = trackColor(p.index);
  const state = useAudio(t, p.page, p.span, p.samples),
    x = state?.data;
  const gain = useMemo(() => (p.auto && x ? peakGain(x) : 0), [p.auto, x]);
  useEffect(() => {
    p.register(t.id, x);
    return () => p.register(t.id);
  }, [x, t.id]);
  return (
    <section
      className={"ss-strip" + (p.active ? " current" : "")}
      style={{ "--track": color } as React.CSSProperties}
    >
      <div className="ss-row ss-head">
        <button className="ss-label" onClick={p.activate} title="切换监听轨道">
          {label(p.index)} {p.active ? "监听" : "试听"}
        </button>
        <strong title={t.path} onClick={p.activate}>
          {name(t.path)}
        </strong>
        <span className="ss-meta">
          {t.rate.toLocaleString("en-US")} Hz　{t.channels} ch　{t.codec.replace("pcm_", "")}
          {" · "}
          {clock(t.duration, 2)}
        </span>
        {t.channels > 1 && (
          <>
            <select
              aria-label={label(p.index) + " 通道"}
              value={t.channel}
              onChange={(e) => p.change(+e.target.value)}
            >
              {Array.from({ length: t.channels }, (_, i) => (
                <option key={i} value={i}>
                  CH {i + 1}
                </option>
              ))}
              <option value={-1}>平均混音</option>
            </select>
            {p.toggleChannels && (
              <button className="accent" onClick={p.toggleChannels}>
                {p.all ? "仅前 4 通道" : "显示全部通道 (" + t.channels + ")"}
              </button>
            )}
            <button title="把下一个通道作为新轨道" onClick={p.duplicate}>
              ＋通道
            </button>
          </>
        )}
        <button title="移除轨道" onClick={p.remove}>
          ×
        </button>
      </div>
      {x?.length ? (
        <>
          <Plot
            compact={p.compact}
            gain={gain}
            data={x}
            rate={t.rate}
            page={p.page}
            view={p.view}
            selection={p.selection}
            cursor={p.cursor}
            mode={p.mode}
            color={color}
            maxHz={p.maxHz}
            floor={p.floor}
            windowMs={p.windowMs}
            onPick={p.pick}
          />
          <div className="ss-row ss-bottom">
            <Levels x={x} rate={t.rate} range={p.selection ?? p.view} />
            <span className="ss-fill" />
            <span title="本段波形和频谱的显示增益，电平读数保持原值">
              显示 {gain > 0 ? "+" : ""}
              {gain.toFixed(1)} dB
            </span>
          </div>
        </>
      ) : (
        <div className={"ss-state" + (state?.error ? " warn" : "")}>
          {state?.error ??
            (x
              ? "该轨在此时间段已结束"
              : "正在读取原始采样点… " + Math.round((state?.progress ?? 0) * 100) + "%")}
        </div>
      )}
    </section>
  );
}

export function Studio({ root, initial, open, samples }: Props) {
  const [tracks, setTracks] = useState<Track[]>([]),
    [active, setActive] = useState(0);
  const [browser, show] = useState(!initial),
    [folder, setFolder] = useState<Listing>(),
    [input, setInput] = useState(initial ?? root);
  const [query, filter] = useState(""),
    [offset, setOffset] = useState(0);
  const [rawPath, setRawPath] = useState(""),
    [raw, setRaw] = useState<Raw>({ rate: 16000, channels: 1, encoding: "s16le" });
  const [error, fail] = useState(""),
    [loading, busy] = useState(false);
  const [auto, scale] = useState(true),
    [match, normalize] = useState(false);
  const [dense, setDense] = useState<boolean>();
  const compact = dense ?? tracks.length >= 3;
  const [mode, setMode] = useState("双视图"),
    [floor, setFloor] = useState(90),
    [ms, setMs] = useState(32),
    [hz, setHz] = useState(0);
  const [jump, setJump] = useState("");
  const [page, setPage] = useState(0),
    [zoom, setZoom] = useState<Span | null>(null);
  const [cursor, seek] = useState(0),
    [selection, select] = useState<Span | null>(null);
  const [loop, repeat] = useState(false),
    [speed, setSpeed] = useState(1),
    [volume, setVolume] = useState(0.8),
    [playing, setPlaying] = useState(false);
  const id = useRef(0),
    request = useRef(0),
    samplesById = useRef(new Map<number, Float32Array>());
  const [player] = useState(() => new Player());
  const duration = Math.max(0, ...tracks.map((t) => t.duration));
  const windowSec = Math.min(30, Math.floor(1536000 / Math.max(1, ...tracks.map((t) => t.rate))) || 1);
  const span = Math.max(0, Math.min(windowSec, duration - page));
  const view: Span = zoom ?? [0, span];
  const current = tracks[active];
  function stop() {
    if (player.playing) seek(player.time);
    player.stop();
    setPlaying(false);
  }
  function pick(t: number, s: Span | null) {
    stop();
    seek(t);
    select(s);
  }
  function go(start: number) {
    pick(0, null);
    setPage(start);
    setZoom(null);
  }
  function level(data: Float32Array | undefined, v = volume, norm = match) {
    return norm && data ? v * 10 ** (peakGain(data, -6) / 20) : v;
  }
  function play(i = active, time = cursor, cycling = loop, rate = speed) {
    const t = tracks[i],
      data = samplesById.current.get(t.id);
    if (!data?.length) {
      fail("该轨正在读取或已结束，请选择有音频的时间段。");
      return;
    }
    try {
      fail("");
      player.play(data, t.rate, time, selection ?? [0, span], cycling, rate, level(data), (end) => {
        setPlaying(false);
        seek(end);
      });
      setPlaying(true);
    } catch (e) {
      fail(msg(e));
      setPlaying(false);
    }
  }
  function activate(i: number) {
    if (i === active) return;
    const resume = player.playing;
    const time = resume ? player.time : cursor;
    if (resume && time >= (samplesById.current.get(tracks[i].id)?.length ?? 0) / tracks[i].rate) {
      fail("目标轨道在播放位置没有可用的音频。");
      return;
    }
    stop();
    setActive(i);
    if (resume) play(i, time);
  }
  function toggle() {
    if (player.playing) stop();
    else play();
  }
  function register(k: number, x?: Float32Array) {
    if (x) samplesById.current.set(k, x);
    else samplesById.current.delete(k);
  }
  function add(info: AudioInfo) {
    ++request.current;
    busy(false);
    stop();
    const group = ++id.current;
    const incoming = Array.from({ length: Math.min(info.channels, defaultChannels) }, (_, channel) => ({
      ...info,
      channel,
      id: ++id.current,
      group,
    }));
    setTracks([...tracks, ...incoming]);
    if (!tracks.length || page >= info.duration) go(0);
    else if (info.rate * windowSec > 1536000) go(page);
    show(false);
    fail("");
  }
  // Keep each opening of a file independent, even for the same path with different raw settings.
  const groups = useMemo(() => {
    const map = new Map<number, Track[]>();
    for (const t of tracks) {
      const group = map.get(t.group);
      if (group) group.push(t);
      else map.set(t.group, [t]);
    }
    return map;
  }, [tracks]);
  function replaceGroup(t: Track, group: Track[]) {
    const before = tracks.findIndex((v) => v.group === t.group);
    const after = before + groups.get(t.group)!.length;
    const next = [...tracks.slice(0, before), ...group, ...tracks.slice(after)];
    const selected = next.indexOf(current);
    if (selected < 0) stop();
    setActive(selected < 0 ? before : selected);
    setTracks(next);
  }
  function showChannels(t: Track, all: boolean) {
    const existing = new Map(groups.get(t.group)!.map((v) => [v.channel, v]));
    const size = all ? t.channels : defaultChannels;
    replaceGroup(
      t,
      Array.from(
        { length: size },
        (_, channel) => existing.get(channel) ?? { ...t, channel, id: ++id.current },
      ),
    );
  }
  function duplicate(t: Track) {
    const group = groups.get(t.group)!;
    const used = new Set(group.map((other) => other.channel));
    let channel = (t.channel + 1) % t.channels;
    for (let i = 0; i < t.channels && used.has(channel); i++) channel = (channel + 1) % t.channels;
    replaceGroup(t, [...group, { ...t, channel, id: ++id.current }]);
  }
  function remove(i: number) {
    ++request.current;
    busy(false);
    stop();
    const left = tracks.filter((_, j) => i !== j);
    setTracks(left);
    setActive(Math.max(0, Math.min(left.length - 1, active - (i < active ? 1 : 0))));
    go(page >= Math.max(0, ...left.map((t) => t.duration)) ? 0 : page);
    if (!left.length) browse(folder?.path ?? parent(tracks[i].path));
  }
  async function browse(value: string, q = "", off = 0, rawInfo?: Raw) {
    const token = ++request.current;
    const path = value.startsWith("/") || value.startsWith("~") ? value : join(root, value);
    fail("");
    setRawPath("");
    if (isRaw(path) && !rawInfo) {
      busy(false);
      show(true);
      setInput(path);
      setRawPath(path);
      return;
    }
    busy(true);
    try {
      const result = await open({ path, query: q, offset: off, raw: rawInfo });
      if (request.current !== token) return;
      if (result.kind === "audio") {
        add(result);
        setInput(parent(result.path));
        if (folder?.path !== parent(result.path)) {
          setFolder(undefined);
          filter("");
        }
      } else {
        setFolder(result);
        setInput(result.path);
        filter(q);
        setOffset(off);
        show(true);
      }
    } catch (e) {
      if (request.current === token) {
        fail(msg(e));
        show(true);
      }
    } finally {
      if (request.current === token) busy(false);
    }
  }
  useEffect(() => {
    void browse(initial ?? root);
    return () => {
      request.current++;
      player.close();
    };
  }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function tick() {
      if (player.playing) {
        seek(player.time);
        frame = requestAnimationFrame(tick);
      }
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  function zoomBy(f: number) {
    const size = clamp((view[1] - view[0]) * f, Math.min(0.001, span), span);
    const center = cursor >= view[0] && cursor <= view[1] ? cursor : (view[0] + view[1]) / 2;
    const start = clamp(center - size / 2, 0, span - size);
    setZoom(size >= span ? null : [start, start + size]);
  }
  function toggleLoop() {
    repeat(!loop);
    if (player.playing) play(active, player.time, !loop);
  }
  function keyboard(e: React.KeyboardEvent) {
    if (
      !current ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
    )
      return;
    const key = e.key.toLowerCase();
    if (key === " ") toggle();
    else if (key === "l") toggleLoop();
    else if (key === "escape") {
      pick(cursor, null);
      setZoom(null);
    } else if (key === "+" || key === "=") zoomBy(0.5);
    else if (key === "-") zoomBy(2);
    else if ("abcdef".slice(0, tracks.length).includes(key)) activate("abcdef".indexOf(key));
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  return (
    <div
      className={"scope-app" + (compact ? " ss-compact" : "")}
      tabIndex={0}
      onKeyDown={keyboard}
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest("input,select,button"))
          e.currentTarget.focus({ preventScroll: true });
      }}
    >
      <style>{css}</style>
      <div className="ss-top">
        <div className="ss-row">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            stroke="#55e2c3"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            {[6, 14, 22, 10, 18, 6].map((h, i) => (
              <path key={i} d={"M" + (4 + 4 * i) + " " + (14 - h / 2) + "v" + h} />
            ))}
          </svg>
          <strong className="ss-brand">Speech Scope</strong>
          <span className="ss-sub">语音分析</span>
          <span className="ss-fill" />
          <button
            className="accent"
            onClick={() => {
              if (browser && current) {
                request.current++;
                busy(false);
                show(false);
              } else
                void browse(
                  folder?.path ?? (current ? parent(current.path) : root),
                  query,
                  folder ? offset : 0,
                );
            }}
          >
            {browser && current ? "收起文件" : "＋ 添加音轨"}
          </button>
        </div>
        {current && (
          <>
            <div className="ss-row ss-controls">
              <button className="play" onClick={toggle} title="空格">
                {playing ? "Ⅱ 暂停" : "▶ 播放"}
              </button>
              <button
                onClick={() => {
                  stop();
                  seek(selection?.[0] ?? 0);
                }}
                title="回到选区或本段起点"
              >
                |◀
              </button>
              <button className={loop ? "on" : ""} onClick={toggleLoop} title="循环选区或本段 (L)">
                ↻ 循环
              </button>
              <span className="timer">
                {clock(page + cursor)} <small>/ {clock(duration, 1)}</small>
              </span>
              <span className="ss-fill" />
              {tracks.length > 6 ? (
                <select aria-label="监听轨道" value={active} onChange={(e) => activate(+e.target.value)}>
                  {tracks.map((t, i) => (
                    <option key={t.id} value={i}>
                      {label(i)} · {t.channel === -1 ? "混音" : "CH " + (t.channel + 1)} · {name(t.path)}
                    </option>
                  ))}
                </select>
              ) : (
                tracks.map((t, i) => (
                  <button
                    key={t.id}
                    title={t.path}
                    style={i === active ? { background: trackColor(i), color: "#071c24" } : undefined}
                    onClick={() => activate(i)}
                  >
                    {label(i)}
                  </button>
                ))
              )}
              <select
                aria-label="速度"
                value={speed}
                onChange={(e) => {
                  setSpeed(+e.target.value);
                  if (player.playing) play(active, player.time, loop, +e.target.value);
                }}
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                  <option key={n} value={n}>
                    {n}×
                  </option>
                ))}
              </select>
              <button
                className={match ? "on" : ""}
                title="切换原音量 / 峰值对齐（本段峰值 −6 dBFS，最多增益 60 dB）"
                onClick={() => {
                  normalize(!match);
                  player.volume(level(samplesById.current.get(current.id), volume, !match));
                }}
              >
                {match ? "峰值对齐" : "原音量"}
              </button>
              <input
                aria-label="音量"
                type="range"
                min="0"
                max="1"
                step=".01"
                value={volume}
                onChange={(e) => {
                  setVolume(+e.target.value);
                  player.volume(level(samplesById.current.get(current.id), +e.target.value));
                }}
              />
            </div>
            {duration > windowSec && (
              <div className="ss-row pages">
                <button disabled={!page} onClick={() => go(Math.max(0, page - windowSec))}>
                  ‹ 上一段
                </button>
                <input
                  type="range"
                  aria-label="分段定位"
                  min="0"
                  max={Math.ceil(duration / windowSec) - 1}
                  value={Math.floor(page / windowSec)}
                  onChange={(e) => go(+e.target.value * windowSec)}
                />
                <span>
                  {clock(page, 1)} – {clock(page + span, 1)}
                </span>
                <form
                  className="ss-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (jump !== "" && +jump < duration && +jump >= 0) {
                      go(+jump);
                      setJump("");
                    }
                  }}
                >
                  <input
                    type="number"
                    min="0"
                    max={duration}
                    step="any"
                    value={jump}
                    onChange={(e) => setJump(e.target.value)}
                    aria-label="分段起点（秒）"
                    placeholder="起始秒"
                    style={{ width: 83, flex: "none" }}
                  />
                  <button>跳转</button>
                </form>
                <button disabled={page + span >= duration} onClick={() => go(page + windowSec)}>
                  下一段 ›
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {error && (
        <div className="ss-row ss-error">
          <span className="ss-fill">{error}</span>
          <button onClick={() => fail("")}>×</button>
        </div>
      )}
      {browser && (
        <div className="ss-browser">
          {!current && (
            <>
              <h2>打开服务器上的录音</h2>
              <p>选择一条音频开始分析。添加混合音、增强结果或参考音后，可在相同时间点切换试听。</p>
            </>
          )}
          <form
            className="ss-row"
            onSubmit={(e) => {
              e.preventDefault();
              void browse(input.trim().replace(/^["']|["']$/g, ""));
            }}
          >
            <button type="button" onClick={() => browse(root)}>
              工作区
            </button>
            <button type="button" title="上级目录" onClick={() => browse(parent(folder?.path ?? input))}>
              ↑
            </button>
            <input
              aria-label="服务器路径"
              className="ss-fill"
              value={input}
              placeholder="粘贴服务器文件或目录路径"
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="accent" disabled={loading}>
              {loading ? "读取中" : "打开"}
            </button>
          </form>
          {rawPath && (
            <div className="ss-row ss-raw">
              <b>裸 PCM</b>
              <select
                aria-label="编码"
                value={raw.encoding}
                onChange={(e) => setRaw({ ...raw, encoding: e.target.value as Raw["encoding"] })}
              >
                {encodings.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <input
                aria-label="采样率"
                type="number"
                value={raw.rate}
                onChange={(e) => setRaw({ ...raw, rate: +e.target.value })}
              />{" "}
              Hz
              <input
                aria-label="通道数"
                type="number"
                value={raw.channels}
                onChange={(e) => setRaw({ ...raw, channels: +e.target.value })}
              />{" "}
              通道
              <button onClick={() => browse(rawPath, "", 0, raw)}>按此参数读取</button>
            </div>
          )}
          {folder && (
            <>
              <form
                className="ss-row filter"
                onSubmit={(e) => {
                  e.preventDefault();
                  void browse(folder.path, query);
                }}
              >
                <input
                  className="ss-fill"
                  placeholder="筛选当前目录，回车搜索"
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                />
                <button>搜索</button>
                <span>{folder.total} 项</span>
                <button
                  type="button"
                  disabled={!offset}
                  onClick={() => browse(folder.path, query, offset - 150)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  disabled={offset + 150 >= folder.total}
                  onClick={() => browse(folder.path, query, offset + 150)}
                >
                  ›
                </button>
              </form>
              <div className="ss-list">
                {folder.entries.map((f) => (
                  <button
                    key={f.name}
                    title={f.name}
                    disabled={loading}
                    onClick={() => browse(join(folder.path, f.name))}
                  >
                    <span>{f.directory ? "▸" : "＋"}</span>
                    <span className="ss-fill">{f.name}</span>
                    <small>{f.directory ? "目录" : f.name.split(".").pop()?.toUpperCase()}</small>
                  </button>
                ))}
                {!folder.total && <p>未找到匹配的目录或音频。</p>}
              </div>
            </>
          )}
        </div>
      )}
      {current && (
        <>
          <div className="ss-row ss-tools">
            <button
              className={auto ? "on" : ""}
              title="切换各轨自适应显示 / 统一绝对刻度"
              onClick={() => scale(!auto)}
            >
              {auto ? "自适应" : "原幅"}
            </button>
            <select aria-label="视图" value={mode} onChange={(e) => setMode(e.target.value)}>
              {["双视图", "波形", "频谱"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            {mode !== "波形" && (
              <>
                <select
                  aria-label="Hann 窗长"
                  title="Hann 窗长"
                  value={ms}
                  onChange={(e) => setMs(+e.target.value)}
                >
                  {[8, 16, 32, 64, 128].map((n) => (
                    <option key={n} value={n}>
                      {n} ms
                    </option>
                  ))}
                </select>
                <select aria-label="频率上限" value={hz} onChange={(e) => setHz(+e.target.value)}>
                  <option value={0}>原频宽</option>
                  {[2000, 4000, 8000, 12000, 16000, 24000].map((n) => (
                    <option key={n} value={n}>
                      {n / 1000} kHz
                    </option>
                  ))}
                </select>
                <select aria-label="动态范围" value={floor} onChange={(e) => setFloor(+e.target.value)}>
                  {[60, 80, 90, 100, 120].map((n) => (
                    <option key={n} value={n}>
                      −{n} dB
                    </option>
                  ))}
                </select>
                <span className="ss-scale" style={{ background: gradient }} />0
              </>
            )}
            <span className="ss-fill" />
            <button onClick={() => setDense(!compact)}>{compact ? "标准高度" : "紧凑排列"}</button>
            <button title="缩小" onClick={() => zoomBy(2)}>
              −
            </button>
            <button title="放大" onClick={() => zoomBy(0.5)}>
              ＋
            </button>
            <button disabled={!selection} onClick={() => setZoom(selection)}>
              放大选区
            </button>
            <button onClick={() => setZoom(null)}>全段</button>
          </div>
          {zoom && (
            <div className="ss-row pages">
              平移
              <input
                type="range"
                min="0"
                max={Math.max(0, span - view[1] + view[0])}
                step="any"
                value={view[0]}
                onChange={(e) => setZoom([+e.target.value, +e.target.value + view[1] - view[0]])}
              />
            </div>
          )}
          <div className="ss-row ss-help">
            {selection ? (
              <>
                <b>选区</b> {clock(page + selection[0])} – {clock(page + selection[1])}
                {" · "}
                {((selection[1] - selection[0]) * 1000).toFixed(2)} ms
                <button onClick={() => pick(cursor, null)}>清除</button>
              </>
            ) : (
              "单击定位 · 拖动选区 · 空格播放 · L 循环 · A–F 切轨"
            )}
            <span className="ss-fill" />
            {selection ? "选区" : "视区"}电平
          </div>
          {tracks.map((t, i) => {
            const group = groups.get(t.group)!;
            const first = group[0] === t;
            const all = first && group.length === t.channels && group.every((v, j) => v.channel === j);
            return (
              <Strip
                compact={compact}
                all={all}
                toggleChannels={
                  first && t.channels > defaultChannels ? () => showChannels(t, !all) : undefined
                }
                auto={auto}
                key={t.id}
                track={t}
                index={i}
                active={i === active}
                samples={samples}
                page={page}
                span={span}
                cursor={cursor}
                view={view}
                selection={selection}
                mode={mode}
                floor={floor}
                maxHz={hz}
                windowMs={ms}
                register={register}
                activate={() => activate(i)}
                remove={() => remove(i)}
                change={(channel) => {
                  stop();
                  setTracks(tracks.map((v) => (v === t ? { ...v, channel } : v)));
                }}
                duplicate={() => duplicate(t)}
                pick={(time, range) => {
                  setActive(i);
                  pick(time, range);
                }}
              />
            );
          })}
        </>
      )}
    </div>
  );
}
