import { useAudio, gainFor, ready, type AudioSource, type AudioState } from "./loading";
import { usePlotNavigation } from "./navigation";
import { Timeline, Interval } from "./timeline";
import { Comparison, useAnalysis, Readout, type Reading, type Measure } from "./comparison";
import { useText } from "./i18n";
import { Fragment, useEffect, useRef, useState, useMemo } from "react";
import type { RpcInput } from "@getpaseo/plugin";
import { openRpc, encodings, isRaw, type Raw, type Listing, type AudioInfo } from "../shared/audio";
import { Player } from "./player";
import { clamp, clock, gradient, stats } from "./dsp";
import { Plot, type Span } from "./plot";
import { css } from "./style";

type Props = {
  measure: Measure;
  root: string;
  initial?: string;
  open: (i: RpcInput<typeof openRpc>) => Promise<AudioInfo | Listing>;
  source: AudioSource;
};
type Track = AudioInfo & { audible: boolean; id: number; group: number; channel: number };
const name = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const join = (p: string, f: string) => p.replace(/\/$/, "") + "/" + f;
const defaultChannels = 4;
const label = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function Levels({
  x,
  rate,
  range: [start, end],
  row,
  gain,
  radius,
}: {
  x: Float32Array;
  rate: number;
  range: Span;
  row?: Reading;
  gain: number;
  radius: number;
}) {
  const tr = useText();
  const values = useMemo(() => stats(x, start * rate, end * rate), [x, rate, start, end]);
  const db = (v: number) => (isFinite(v) ? v.toFixed(1) : "−∞");
  return (
    <div className={"levels" + (row ? " measured" : "")}>
      {row && <Readout row={row} radius={radius} />}
      {values.samples ? (
        <div className="ss-stats">
          <span className="ss-peak">
            {tr("peak")} <b>{db(values.peak)}</b> dBFS
          </span>
          <span className="ss-rms">
            RMS <b>{db(values.rms)}</b> dBFS
          </span>
          <span title={tr("fullTip")} className={values.full ? "warn" : "ss-full"}>
            {tr("full")} {values.full}
          </span>
          <span className="ss-count">
            {values.samples.toLocaleString()} {tr("samples")}
          </span>
          {gain !== 0 && (
            <span className="ss-gain" title={tr("gainHint")}>
              {tr("display")} {gain > 0 ? "+" : ""}
              {gain.toFixed(1)} dB
            </span>
          )}
        </div>
      ) : (
        tr("empty")
      )}
    </div>
  );
}
function FileName({ track: t }: { track: Track }) {
  return (
    <div
      className="ss-file"
      title={
        t.path +
        " · " +
        t.rate +
        " Hz · " +
        t.channels +
        " ch · " +
        t.codec +
        " · " +
        clock(t.duration, 2)
      }
    >
      <strong>{name(t.path)}</strong>
      <span className="ss-meta">
        {t.rate.toLocaleString()} Hz　{t.channels} ch　{t.codec.replace("pcm_", "")}
        {"　"}
        {clock(t.duration, 2)}
      </span>
    </div>
  );
}
function DisplayProgress({
  tracks,
  samples,
  drawn,
}: {
  tracks: Track[];
  samples: Map<number, AudioState>;
  drawn: Map<number, number>;
}) {
  const tr = useText();
  let count = 0,
    loaded = 0,
    rendered = 0,
    complete = 0,
    failed = 0;
  for (const { id } of tracks) {
    const state = samples.get(id);
    if (state?.data?.length === 0) continue;
    count++;
    if (state?.error) failed++;
    loaded += state?.progress ?? (state?.data ? 1 : 0);
    const fraction = state?.data ? (drawn.get(id) ?? 0) : 0;
    rendered += fraction;
    if (fraction === 1) complete++;
  }
  if (!count) return <div className="ss-progress">{tr("ended")}</div>;
  const meter = (label: string, value: number) => {
    const pct = Math.floor((value * 100) / count);
    return (
      <div className="ss-meter" role="progressbar" aria-label={label} aria-valuenow={pct}>
        {label}
        <b>{pct}%</b>
        <span>
          <i style={{ width: pct + "%" }} />
        </span>
      </div>
    );
  };
  return (
    <div className="ss-progress" data-complete={complete === count}>
      {meter(tr("segmentProgress"), loaded)}
      {meter(tr("viewProgress"), rendered)}
      <span className={failed ? "warn" : "ss-completion"}>
        {failed
          ? tr("loadFailed")
          : complete === count
            ? "✓ " + tr("viewComplete")
            : tr("tracksComplete")}{" "}
        {failed || complete}/{count}
      </span>
    </div>
  );
}

type StripProps = {
  onDraw: (fraction: number) => void;
  compact: boolean;
  scale: string;
  commonGain: number;
  row?: Reading;
  radius: number;
  track: Track;
  index: number;

  page: number;
  span: number;
  cursor: number;
  view: Span;
  selection: Span | null;
  mode: string;
  windowMs: number;
  floor: number;
  maxHz: number;
  source: AudioSource;
  register: (k: number, x?: AudioState) => void;
  toggleSound: (solo: boolean) => void;
  remove: () => void;
  change: (ch: number) => void;
  duplicate: () => void;
  pick: (t: number, s: Span | null) => void;
};
function Strip(p: StripProps) {
  const tr = useText();
  const t = p.track,
    row = p.row;
  const channel = t.channel < 0 ? tr("mix") : "CH " + (t.channel + 1);
  const state = useAudio(t, p.page, p.span, p.source, p.selection, p.view, p.windowMs),
    x = state?.data;
  const gain = p.scale === "joint" ? p.commonGain : p.scale === "auto" ? gainFor(state) : 0;
  const complete = ready(state, t.rate, p.selection ?? p.view);
  const progress = Math.floor(100 * (state?.progress ?? 0));

  useEffect(() => {
    p.register(t.id, state);
    return () => p.register(t.id);
  }, [state, t.id]);
  return (
    <section
      className={"ss-strip" + (t.audible ? " current" : "")}
      aria-label={name(t.path) + " " + channel}
      data-gain={gain}
    >
      <div className="ss-head">
        <div className="ss-row ss-channel">
          {t.channels > 1 ? (
            <select
              aria-label={label(p.index) + " " + tr("channel")}
              value={t.channel}
              onChange={(e) => p.change(+e.target.value)}
            >
              {Array.from({ length: t.channels }, (_, i) => (
                <option key={i} value={i}>
                  CH {i + 1}
                </option>
              ))}
              <option value={-1}>{tr("mix")}</option>
            </select>
          ) : (
            <b>CH 1</b>
          )}
          <button
            className="ss-x"
            aria-label={tr("remove") + " " + name(t.path) + " " + channel}
            title={tr("remove")}
            onClick={p.remove}
          >
            ×
          </button>
        </div>
        <div className="ss-row">
          <button
            className="ss-label"
            role="switch"
            aria-checked={t.audible}
            aria-label={name(t.path) + " " + channel + " " + tr("sound")}
            onClick={(e) => p.toggleSound(e.shiftKey)}
            title={tr("soundHint") + (p.index < 6 ? " (" + label(p.index) + ")" : "")}
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 9h4l5-4v14l-5-4H3z" />
              <path d={t.audible ? "M16 9q3 3 0 6M19 6q6 6 0 12" : "M16 9l6 6m0-6-6 6"} />
            </svg>
            {t.audible ? tr("on") : tr("off")}
          </button>

          {t.channels > 1 && (
            <button
              className="ss-x"
              title={tr("nextChannel")}
              aria-label={tr("addChannel") + " " + channel}
              onClick={p.duplicate}
            >
              ＋
            </button>
          )}
        </div>
        {row && (
          <>
            <span
              className={"ss-tag " + (row.early ? "ss-early" : row.high ? "ss-high" : "")}
              title={row.tag}
            >
              {row.tag}
            </span>
            <span className={"ss-mini " + (row.early ? "ss-early" : "")}>
              {row.time}
              {row.inverted && <b className="warn"> · {tr("inverse")}</b>}
            </span>
            <span className={"ss-mini " + (row.high ? "ss-high" : "")}>{row.rms} dBFS</span>
          </>
        )}
      </div>
      {state && x?.length ? (
        <>
          <Plot
            compact={p.compact}
            gain={gain}
            data={x}
            state={state}
            onDraw={p.onDraw}
            rate={t.rate}
            page={p.page}
            view={p.view}
            selection={p.selection}
            cursor={p.cursor}
            mode={p.mode}
            color="#85bff6"
            maxHz={p.maxHz}
            floor={p.floor}
            windowMs={p.windowMs}
            onPick={p.pick}
          />
          {complete ? (
            <Levels
              x={x}
              rate={t.rate}
              range={p.selection ?? p.view}
              row={row}
              radius={p.radius}
              gain={gain}
            />
          ) : (
            <div className="ss-loading">
              {row ? (
                <Readout row={row} radius={p.radius} />
              ) : (
                <>
                  <span>
                    {tr("loadingSamples")} {progress}%
                  </span>
                  <progress value={progress} max={100} />
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <div className={"ss-state" + (state?.error ? " warn" : "")}>
          {state?.error ??
            (x
              ? tr("ended")
              : tr("loadingSamples") + " " + Math.round((state?.progress ?? 0) * 100) + "%")}
        </div>
      )}
    </section>
  );
}

export function Studio({ root, initial, open, source, measure }: Props) {
  const tr = useText();
  const [target, choose] = useState<number>();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [drawn, setDrawn] = useState(() => new Map<number, number>());
  const [loaded, bumpLoaded] = useState(0);
  const [browser, show] = useState(!initial),
    [folder, setFolder] = useState<Listing>(),
    [input, setInput] = useState(initial ?? root);
  const [query, filter] = useState(""),
    [offset, setOffset] = useState(0);
  const [rawPath, setRawPath] = useState(""),
    [raw, setRaw] = useState<Raw>({ rate: 16000, channels: 1, encoding: "s16le" });
  const [error, fail] = useState(""),
    [loading, busy] = useState(false);
  const [scale, setScale] = useState("fixed");
  const summary = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState("");
  const [sidebar, setSidebar] = useState(true);
  useEffect(() => {
    const bar = top.current!;
    const observer = new ResizeObserver(() =>
      bar.parentElement?.style.setProperty("--transport", bar.offsetHeight + "px"),
    );
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const togglePanel = (name: string) => setPanel(panel === name ? "" : name);
  const [match, normalize] = useState(false);
  const [dense, setDense] = useState<boolean>();
  const compact = dense ?? tracks.length >= 3;
  const [mode, setMode] = useState("both"),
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
    samplesById = useRef(new Map<number, AudioState>());
  const [buffering, buffer] = useState(false);
  const [player] = useState(() => new Player());
  const duration = Math.max(0, ...tracks.map((t) => t.duration));
  const windowSec = Math.min(30, Math.floor(1536000 / Math.max(1, ...tracks.map((t) => t.rate))) || 1);
  const span = Math.max(0, Math.min(windowSec, duration - page));
  const navigation = usePlotNavigation(span, setZoom);
  const view: Span = zoom ?? [0, span];
  const current = tracks[0];
  const enabled = tracks.filter((t) => t.audible).length;
  function stop() {
    buffer(false);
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
  function inputs() {
    return tracks.flatMap((t) => {
      const state = samplesById.current.get(t.id);
      const data = state?.data;
      if (!t.audible || !data?.length || !ready(state, t.rate, selection, 2)) return [];
      return [
        { id: t.id, data, rate: t.rate, gain: volume * (match ? 10 ** (gainFor(state, -6) / 20) : 1) },
      ];
    });
  }
  useEffect(() => {
    if (buffering) {
      play();
      return;
    }
    if (!player.playing) return;
    try {
      player.mix(inputs());
    } catch (e) {
      stop();
      fail(msg(e));
    }
  }, [tracks, loaded, volume, match]);
  function play(time = cursor, cycling = loop, rate = speed) {
    try {
      fail("");
      for (const t of tracks) {
        if (!t.audible) continue;
        const state = samplesById.current.get(t.id);
        if (state?.error) throw new Error(state.error);
        if (!ready(state, t.rate, selection, 2)) {
          player.prepare();
          buffer(true);
          return;
        }
      }
      buffer(false);
      player.play(inputs(), time, selection ?? [0, span], cycling, rate, (end) => {
        setPlaying(false);
        seek(end);
      });
      setPlaying(true);
    } catch (e) {
      stop();
      fail(msg(e));
    }
  }
  function toggleSound(i: number, solo = false) {
    setTracks((prev) =>
      prev.map((t, j) =>
        solo ? { ...t, audible: i === j } : i === j ? { ...t, audible: !t.audible } : t,
      ),
    );
  }
  function toggle() {
    if (player.playing || buffering) stop();
    else play();
  }
  function register(k: number, x?: AudioState) {
    if (x) samplesById.current.set(k, x);
    else samplesById.current.delete(k);
    bumpLoaded((n) => n + 1);
  }
  function add(info: AudioInfo) {
    ++request.current;
    busy(false);
    stop();
    const group = ++id.current;
    const incoming = Array.from({ length: Math.min(info.channels, defaultChannels) }, (_, channel) => ({
      ...info,
      audible: true,
      channel,
      id: ++id.current,
      group,
    }));
    setTracks([...tracks, ...incoming]);
    if (!tracks.length || page >= info.duration) go(0);
    else if (info.rate * windowSec > 1536000) go(page);
    show(false);
    setPanel("");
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
  const arrays = Array.from(groups.values(), (g) => g[0]).filter((t) => t.channels > 1);
  const file = arrays.find((t) => t.group === target) ?? arrays[0];
  const analysis = useAnalysis(file, page, selection, measure);
  const commonGain = useMemo(() => {
    if (scale !== "joint") return 0;
    let gain = Infinity;
    for (const data of samplesById.current.values()) gain = Math.min(gain, gainFor(data, -1, Infinity));
    return Number.isFinite(gain) ? gain : 0;
  }, [scale, loaded]);
  function fileHeader(t: Track) {
    const group = groups.get(t.group)!;
    const all = group.length === t.channels && group.every((v, j) => v.channel === j);
    return (
      <>
        <FileName track={t} />
        {t.channels > defaultChannels && (
          <button className="accent ss-all" onClick={() => showChannels(t, !all)}>
            {all ? tr("firstFour") : tr("all") + " (" + t.channels + ")"}
          </button>
        )}
      </>
    );
  }
  function replaceGroup(t: Track, group: Track[]) {
    const before = tracks.findIndex((v) => v.group === t.group);
    const after = before + groups.get(t.group)!.length;
    const next = [...tracks.slice(0, before), ...group, ...tracks.slice(after)];

    setTracks(next);
  }
  function showChannels(t: Track, all: boolean) {
    const existing = new Map(groups.get(t.group)!.map((v) => [v.channel, v]));
    const size = all ? t.channels : defaultChannels;
    replaceGroup(
      t,
      Array.from(
        { length: size },
        (_, channel) => existing.get(channel) ?? { ...t, audible: true, channel, id: ++id.current },
      ),
    );
  }
  function duplicate(t: Track) {
    const group = groups.get(t.group)!;
    const used = new Set(group.map((other) => other.channel));
    let channel = (t.channel + 1) % t.channels;
    for (let i = 0; i < t.channels && used.has(channel); i++) channel = (channel + 1) % t.channels;
    replaceGroup(t, [...group, { ...t, audible: true, channel, id: ++id.current }]);
  }
  function remove(i: number) {
    ++request.current;
    busy(false);
    stop();
    const left = tracks.filter((_, j) => i !== j);
    setPanel("");
    setTracks(left);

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
    if (player.playing) play(player.time, !loop);
  }
  function keyboard(e: React.KeyboardEvent) {
    if (panel && e.key === "Escape") {
      setPanel("");
      e.stopPropagation();
      return;
    }
    if (e.key === " " && e.target instanceof HTMLButtonElement) return;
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
    else if ("abcdef".slice(0, tracks.length).includes(key))
      toggleSound("abcdef".indexOf(key), e.shiftKey);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  const zoomControls = (
    <div className="ss-zooms">
      <button aria-label={tr("out")} title={tr("out")} onClick={() => zoomBy(2)}>
        −
      </button>
      <button aria-label={tr("in")} title={tr("in")} onClick={() => zoomBy(0.5)}>
        ＋
      </button>
      <button
        disabled={!selection && !zoom}
        onClick={() => {
          setPanel("");
          setZoom(zoom ? null : selection);
        }}
      >
        {zoom ? tr("fit") : tr("zoom")}
      </button>
    </div>
  );
  return (
    <div
      ref={navigation}
      className={"scope-app" + (compact ? " ss-compact" : "") + (sidebar ? "" : " ss-hide-side")}
      tabIndex={0}
      onKeyDown={keyboard}
      onMouseDown={(e) => {
        // Keep the transport shortcuts after a mouse click. Keyboard focus retains native button activation.
        if ((e.target as Element).closest("button") && e.button === 0) {
          e.preventDefault();
          e.currentTarget.focus({ preventScroll: true });
        }
      }}
      onPointerDown={(e) => {
        if (!(e.target as Element).closest(".ss-popup,[data-panel],.ss-summary button,.ss-play-options"))
          setPanel("");
        if (!(e.target as Element).closest("input,select,button"))
          e.currentTarget.focus({ preventScroll: true });
      }}
    >
      <style>{css}</style>
      <div className="ss-top" ref={top}>
        <div className="ss-row ss-controls">
          <svg
            aria-hidden="true"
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
          {current ? (
            <>
              <button className="play" onClick={toggle} title={tr("space")}>
                {buffering ? tr("buffering") : playing ? tr("pause") : tr("play")}
              </button>
              <button
                onClick={() => {
                  stop();
                  seek(selection?.[0] ?? 0);
                }}
                aria-label={tr("rewind")}
                title={tr("rewind")}
              >
                |◀
              </button>
              <button
                className={loop ? "on" : ""}
                aria-pressed={loop}
                onClick={toggleLoop}
                title={tr("loopHint")}
              >
                {tr("loop")}
              </button>
              <span className="timer">
                {clock(page + cursor)} <small>/ {clock(duration, 1)}</small>
              </span>
              <span className="ss-fill" />
              {!enabled && <span className="ss-subtitle warn">{tr("muted")}</span>}
              {enabled < tracks.length && (
                <button onClick={() => setTracks((prev) => prev.map((t) => ({ ...t, audible: true })))}>
                  {tr("enable")}
                </button>
              )}
              <button
                data-panel
                className="ss-play-toggle"
                aria-expanded={panel === "play"}
                onClick={() => togglePanel("play")}
                aria-label={tr("playback")}
              >
                {speed}× ▾
              </button>
              <div className={"ss-row ss-play-options" + (panel === "play" ? " open" : "")}>
                <select
                  aria-label={tr("speed")}
                  value={speed}
                  onChange={(e) => {
                    setSpeed(+e.target.value);
                    if (player.playing) play(player.time, loop, +e.target.value);
                  }}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
                <button
                  aria-pressed={match}
                  className={match ? "on" : ""}
                  title={tr("matchHint")}
                  onClick={() => {
                    normalize(!match);
                  }}
                >
                  {match ? tr("matched") : tr("original")}
                </button>
                <input
                  aria-label={tr("volume")}
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={volume}
                  onChange={(e) => {
                    setVolume(+e.target.value);
                  }}
                />
              </div>
            </>
          ) : (
            <span className="ss-fill" />
          )}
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
            {browser && current ? tr("hide") : tr("add")}
          </button>
        </div>
        {current && (
          <>
            <DisplayProgress tracks={tracks} samples={samplesById.current} drawn={drawn} />
            {duration > windowSec && (
              <div className="ss-row pages">
                <button disabled={!page} onClick={() => go(Math.max(0, page - windowSec))}>
                  {tr("previous")}
                </button>
                <input
                  type="range"
                  aria-label={tr("segment")}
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
                    aria-label={tr("startTime")}
                    placeholder={tr("seconds")}
                    style={{ width: 83, flex: "none" }}
                  />
                  <button>{tr("jump")}</button>
                </form>
                <button disabled={page + span >= duration} onClick={() => go(page + windowSec)}>
                  {tr("next")}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {error && (
        <div className="ss-row ss-error" role="alert">
          <span className="ss-fill">{error}</span>
          <button aria-label={tr("clear")} onClick={() => fail("")}>
            ×
          </button>
        </div>
      )}
      {loading && !browser && !current && (
        <div className="ss-row" role="status">
          {tr("loadingInfo")}
        </div>
      )}
      {browser && (
        <div className="ss-browser">
          {!current && (
            <>
              <h2>{tr("heading")}</h2>
              <p>{tr("intro")}</p>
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
              {tr("root")}
            </button>
            <button
              type="button"
              title={tr("parent")}
              aria-label={tr("parent")}
              onClick={() => browse(parent(folder?.path ?? input))}
            >
              ↑
            </button>
            <input
              aria-label={tr("path")}
              className="ss-fill"
              spellCheck={false}
              autoComplete="off"
              value={input}
              placeholder={tr("paste")}
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="accent" disabled={loading}>
              {loading ? tr("loading") : tr("open")}
            </button>
          </form>
          {rawPath && (
            <div className="ss-row ss-raw">
              <b>{tr("raw")}</b>
              <select
                aria-label={tr("encoding")}
                value={raw.encoding}
                onChange={(e) => setRaw({ ...raw, encoding: e.target.value as Raw["encoding"] })}
              >
                {encodings.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <input
                aria-label={tr("rate")}
                type="number"
                value={raw.rate}
                onChange={(e) => setRaw({ ...raw, rate: +e.target.value })}
              />{" "}
              Hz
              <input
                aria-label={tr("channels")}
                type="number"
                value={raw.channels}
                onChange={(e) => setRaw({ ...raw, channels: +e.target.value })}
              />{" "}
              {tr("rawChannels")}
              <button onClick={() => browse(rawPath, "", 0, raw)}>{tr("read")}</button>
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
                  aria-label={tr("filter")}
                  placeholder={tr("filter")}
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                />
                <button>{tr("search")}</button>
                <span>
                  {folder.total} {tr("items")}
                </span>
                <button
                  type="button"
                  aria-label={tr("previous")}
                  disabled={!offset}
                  onClick={() => browse(folder.path, query, offset - 150)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label={tr("next")}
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
                    <small>{f.directory ? tr("folder") : f.name.split(".").pop()?.toUpperCase()}</small>
                  </button>
                ))}
                {!folder.total && <p>{tr("noMatch")}</p>}
              </div>
            </>
          )}
        </div>
      )}
      {current && (
        <>
          <div className="ss-row ss-tools">
            {groups.size === 1 ? (
              fileHeader(current)
            ) : (
              <span className="ss-meta">
                {groups.size} {tr("items")}
              </span>
            )}
            <span className="ss-fill" />
            <div className="ss-views" role="group" aria-label={tr("view")}>
              {(["wave", "spec", "both"] as const).map((v) => (
                <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>
                  {tr(v)}
                </button>
              ))}
            </div>
            <select
              className="ss-scaling"
              aria-label={tr("scale")}
              title={tr("scaleHint")}
              value={scale}
              onChange={(e) => setScale(e.target.value)}
            >
              {(["fixed", "joint", "auto"] as const).map((v) => (
                <option value={v} key={v}>
                  {tr(v)}
                </option>
              ))}
            </select>
            <button
              data-panel
              className="ss-settings-btn"
              aria-label={tr("settings")}
              title={tr("settings")}
              aria-expanded={panel === "settings"}
              onClick={() => togglePanel("settings")}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 6h8m4 0h6M3 17h2m4 0h12" />
                <circle cx="13" cy="6" r="2" />
                <circle cx="7" cy="17" r="2" />
              </svg>
              <span className="ss-long">{tr("settings")}</span>
            </button>
            {panel === "settings" && (
              <div className="ss-row ss-popup ss-settings">
                {mode !== "wave" && (
                  <>
                    <label>
                      {tr("window")}{" "}
                      <select
                        aria-label={tr("window")}
                        title={tr("window")}
                        value={ms}
                        onChange={(e) => setMs(+e.target.value)}
                      >
                        {[8, 16, 32, 64, 128].map((n) => (
                          <option key={n} value={n}>
                            {n} ms
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("frequency")}{" "}
                      <select
                        aria-label={tr("frequency")}
                        value={hz}
                        onChange={(e) => setHz(+e.target.value)}
                      >
                        <option value={0}>{tr("native")}</option>
                        {[2000, 4000, 8000, 12000, 16000, 24000].map((n) => (
                          <option key={n} value={n}>
                            {n / 1000} kHz
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("range")}{" "}
                      <select
                        aria-label={tr("range")}
                        value={floor}
                        onChange={(e) => setFloor(+e.target.value)}
                      >
                        {[60, 80, 90, 100, 120].map((n) => (
                          <option key={n} value={n}>
                            −{n} dB
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <button onClick={() => setDense(!compact)}>
                  {compact ? tr("normal") : tr("compact")}
                </button>
                <button
                  className={"ss-side-choice" + (sidebar ? " on" : "")}
                  aria-pressed={sidebar}
                  onClick={() => setSidebar(!sidebar)}
                >
                  {tr("sidebar")}
                </button>
                {zoomControls}
                <span className="ss-note">{tr("help")}</span>
                <div className="ss-small ss-files-info">
                  {Array.from(groups.values(), (g) => (
                    <FileName key={g[0].group} track={g[0]} />
                  ))}
                </div>
              </div>
            )}
            {zoomControls}
          </div>
          <div ref={summary} className="ss-help ss-row">
            <button
              data-panel
              className="ss-range"
              title={tr("interval")}
              aria-label={tr("interval")}
              aria-expanded={panel === "interval"}
              onClick={() => togglePanel("interval")}
            >
              {selection ? (
                <>
                  {clock(page + selection[0])} – {clock(page + selection[1])}
                </>
              ) : (
                tr("selection") + "…"
              )}
            </button>
            {panel === "interval" && (
              <Interval
                span={span}
                page={page}
                view={view}
                selection={selection}
                pick={(t, r) => {
                  setZoom(null);
                  pick(t, r);
                }}
                close={() => setPanel("")}
              />
            )}
            {selection && (
              <>
                <button title={tr("clear")} aria-label={tr("clear")} onClick={() => pick(cursor, null)}>
                  ×
                </button>
                <span className="ss-duration">
                  {((selection[1] - selection[0]) * 1000).toFixed(2)} ms
                </span>
              </>
            )}
            {file ? (
              <Comparison
                files={arrays}
                file={file}
                choose={choose}
                analysis={analysis}
                expanded={panel === "analysis"}
                expand={(open) => setPanel(open ? "analysis" : "")}
              />
            ) : (
              <span className="ss-fill ss-note">{selection ? tr("selectionLevels") : tr("help")}</span>
            )}
          </div>
          <div className="ss-timeline">
            {zoom ? (
              <div className="ss-pan">
                {tr("pan")}
                <input
                  type="range"
                  min="0"
                  aria-label={tr("pan")}
                  max={Math.max(0, span - view[1] + view[0])}
                  step="any"
                  value={view[0]}
                  onChange={(e) => setZoom([+e.target.value, +e.target.value + view[1] - view[0]])}
                />
              </div>
            ) : (
              <span>
                {tr("enabled")}　{enabled} / {tracks.length}
              </span>
            )}
            <Timeline page={page} view={view} selection={selection} pick={pick} />
            <div className="ss-side-head">
              {file ? (
                <button
                  data-panel
                  aria-expanded={panel === "analysis"}
                  onClick={() => {
                    summary.current?.scrollIntoView({ block: "nearest" });
                    togglePanel("analysis");
                  }}
                >
                  <span>
                    {tr("reference")} CH {analysis.reference + 1}
                  </span>
                  <span>±{analysis.lagMs} ms</span>
                  <span>
                    {analysis.result ? +analysis.result.frequency.toFixed(1) : analysis.inputHz} Hz ▾
                  </span>
                </button>
              ) : (
                tr(selection ? "selectionLevels" : "viewLevels")
              )}
            </div>
          </div>
          {tracks.map((t, i) => {
            return (
              <Fragment key={t.id}>
                {groups.size > 1 && groups.get(t.group)![0] === t && (
                  <div className="ss-group ss-row">{fileHeader(t)}</div>
                )}
                <Strip
                  compact={compact}
                  scale={scale}
                  row={file?.group === t.group ? analysis.readings[t.channel] : undefined}
                  radius={analysis.radius}
                  commonGain={commonGain}
                  track={t}
                  index={i}
                  source={source}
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
                  onDraw={(fraction) =>
                    setDrawn((previous) => {
                      if ((previous.get(t.id) ?? 0) === fraction) return previous;
                      const next = new Map(previous);
                      if (fraction) next.set(t.id, fraction);
                      else next.delete(t.id);
                      return next;
                    })
                  }
                  toggleSound={(solo) => toggleSound(i, solo)}
                  remove={() => remove(i)}
                  change={(channel) => {
                    stop();
                    setTracks(tracks.map((v) => (v === t ? { ...v, channel } : v)));
                  }}
                  duplicate={() => duplicate(t)}
                  pick={(time, range) => {
                    if (t.channels > 1) choose(t.group);
                    pick(time, range);
                  }}
                />
              </Fragment>
            );
          })}
          <div className="ss-footer ss-row">
            {mode !== "wave" && (
              <>
                −{floor} dB
                <span className="ss-scale" style={{ background: gradient }} />0<span>{ms} ms</span>
                <span className="ss-long">{hz ? hz / 1000 + " kHz" : tr("native")}</span>
              </>
            )}
            <span className="ss-fill" />
            {analysis.result && (
              <span>
                {analysis.result.count.toLocaleString()} {tr("samples")}
              </span>
            )}
            <span className="ss-long">{tr("levelsNote")}</span>
          </div>
        </>
      )}
    </div>
  );
}
