import { bins as envelopeBins, bands, columns, type Preview } from "../shared/preview";
import { useText } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { analyzer, clamp, clock, palette } from "./dsp";
export type Span = [number, number];
type Props = {
  compact: boolean;
  data: Float32Array;
  preview?: Preview;
  progress: number;
  rate: number;
  view: Span;
  page: number;
  selection: Span | null;
  cursor: number;
  gain: number;
  color: string;
  windowMs: number;
  floor: number;
  maxHz: number;
  mode: string;
  onPick: (t: number, range: Span | null) => void;
};

const hz = (f: number) => (f >= 1000 ? +(f / 1000).toFixed(2) + "k" : String(Math.round(f)));
function canvasSetup(canvas: HTMLCanvasElement, w: number, h: number) {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  c.font = "10px ui-monospace, Menlo, monospace";
  return c;
}
function wave(
  c: CanvasRenderingContext2D,
  data: Float32Array,
  start: number,
  step: number,
  width: number,
  color: string,
  gain: number,
  waveH: number,
) {
  const half = waveH / 2;
  c.fillStyle = color;
  if (step < 2) {
    c.strokeStyle = color;
    c.lineWidth = 1.2;
    c.beginPath();
    for (
      let i = Math.max(0, Math.floor(start));
      i < Math.min(data.length, Math.ceil(start + width * step) + 1);
      i++
    ) {
      const x = (i - start) / step,
        y = half - clamp(data[i] * gain, -1, 1) * (half - 2);
      c.lineTo(x, y);
      if (step < 0.18) c.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    c.stroke();
    return;
  }
  for (let x = 0; x < width; x++) {
    const a = Math.floor(start + x * step),
      b = Math.min(data.length, Math.floor(start + (x + 1) * step));
    if (a >= b) continue;
    let min = 1,
      max = -1;
    for (let i = a; i < b; i++) {
      min = Math.min(min, data[i]);
      max = Math.max(max, data[i]);
    }
    const y = half - clamp(max * gain, -1, 1) * (half - 2);
    c.fillRect(x, y, 1, Math.max(1, half - clamp(min * gain, -1, 1) * (half - 2) - y));
    if (max >= 1 || min <= -1) {
      c.fillStyle = "#ff695d";
      c.fillRect(x, max >= 1 ? 0 : waveH - 3, 1, 3);
      c.fillStyle = color;
    }
  }
}

export function Plot({
  compact,
  data,
  preview,
  progress,
  rate,
  view: [lo, hi],
  page,
  selection,
  cursor,
  color,
  gain,
  windowMs,
  floor,
  maxHz,
  mode,
  onPick,
}: Props) {
  const tr = useText();
  const host = useRef<HTMLDivElement>(null),
    waveCanvas = useRef<HTMLCanvasElement>(null),
    specCanvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<number | null>(null);
  const previewView = useRef<{ data: Float32Array; lo: number; hi: number; hzTop: number } | null>(null);
  const powers = useRef<Float32Array | null>(null);

  const wh = mode === "spec" ? 0 : compact ? (mode === "wave" ? 140 : 58) : 84;
  const sh = mode === "wave" ? 0 : compact ? (mode === "spec" ? 140 : 82) : 176;
  const hzTop = maxHz || rate / 2;
  useEffect(() => {
    const r = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    r.observe(host.current!);
    return () => r.disconnect();
  }, []);
  useEffect(() => {
    if (!width || !wh) return;
    const c = canvasSetup(waveCanvas.current!, width, wh);
    for (let j = 1; j < 4; j++) {
      c.fillStyle = j === 2 ? "#394959" : "#202d3a";
      c.fillRect(0, (j * wh) / 4, width, 1);
    }
    if (preview) {
      const half = wh / 2,
        scale = 10 ** (gain / 20) * (half - 2);
      c.fillStyle = color;
      for (let i = 0; i < envelopeBins; i++) {
        const left = (((i * preview.count) / envelopeBins / rate - lo) * width) / (hi - lo);
        const right = ((((i + 1) * preview.count) / envelopeBins / rate - lo) * width) / (hi - lo);
        const low = preview.envelope[2 * i] * scale,
          high = preview.envelope[2 * i + 1] * scale;
        c.fillRect(
          Math.floor(left),
          half - high,
          Math.ceil(right) - Math.floor(left),
          Math.max(1, high - low),
        );
      }
    } else wave(c, data, lo * rate, ((hi - lo) * rate) / width, width, color, 10 ** (gain / 20), wh);
  }, [data, preview, width, rate, lo, hi, color, gain, wh]);
  useEffect(() => {
    if (!width || !sh) return;
    const canvas = specCanvas.current!;
    const c = canvas.getContext("2d")!;
    const cols = Math.min(width, 1600);
    // Repaint the same preview in place, without flashing an empty canvas.
    const prev = previewView.current;
    if (
      canvas.width !== cols ||
      canvas.height !== sh ||
      prev?.data !== data ||
      prev.lo !== lo ||
      prev.hi !== hi ||
      prev.hzTop !== hzTop
    ) {
      canvas.width = cols;
      canvas.height = sh;
    }
    previewView.current = preview ? { data, lo, hi, hzTop } : null;
    const image = c.createImageData(cols, sh),
      pixels = image.data;
    if (preview) {
      powers.current = null;
      for (let x = 0; x < cols; x++) {
        const col = Math.floor(((lo + ((hi - lo) * (x + 0.5)) / cols) * rate * columns) / preview.count);
        if (col >= columns) break;
        for (let row = 0; row < sh; row++) {
          const band = Math.floor(((((row + 0.5) / sh) * hzTop * 2) / rate) * bands);
          if (band >= bands) break;
          const level = preview.spectrum[col * bands + band] * 0.5 - 120;
          const rgb = palette[clamp(Math.round((1 + (level + gain) / floor) * 255), 0, 255)];
          const index = 4 * ((sh - 1 - row) * cols + x);
          pixels[index] = rgb[0];
          pixels[index + 1] = rgb[1];
          pixels[index + 2] = rgb[2];
          pixels[index + 3] = 255;
        }
      }
      c.putImageData(image, 0, 0);
      return;
    }
    const values = (powers.current = new Float32Array(sh * cols));
    values.fill(-Infinity);
    const { n, frame } = analyzer(rate, windowMs);
    const bins = ((hzTop / rate) * n) / sh;
    let x = 0,
      id = 0;
    function draw() {
      const start = performance.now(),
        left = x;
      for (; x < cols; x++) {
        if (x > left && performance.now() - start > 10) break;
        const center = (lo + ((hi - lo) * (x + 0.5)) / cols) * rate;
        if (center >= data.length) break;
        const power = frame(data, center);
        for (let row = 0; row < sh; row++) {
          const idx = (sh - 1 - row) * cols + x;
          const a = Math.round(row * bins),
            b = Math.max(a + 1, Math.round((row + 1) * bins) + (row === sh - 1 ? 1 : 0));
          if (a > n / 2) continue;
          let p = 0;
          for (let k = a; k < Math.min(b, n / 2 + 1); k++) p = Math.max(p, power[k]);
          const level = (values[idx] = 10 * Math.log10(p));
          const rgb = palette[clamp(Math.round((1 + (level + gain) / floor) * 255), 0, 255)];
          pixels[4 * idx] = rgb[0];
          pixels[4 * idx + 1] = rgb[1];
          pixels[4 * idx + 2] = rgb[2];
          pixels[4 * idx + 3] = 255;
        }
      }
      if (x > left) c.putImageData(image, 0, 0, left, 0, x - left, sh);
      if (x < cols && (lo + ((hi - lo) * (x + 0.5)) / cols) * rate < data.length)
        id = requestAnimationFrame(draw);
      else {
        // Wheel zoom can finish drawing after the last pointer event. Refresh
        // the hovered bin once the new spectrogram is available.
        setHover((point) => (point && point.y >= wh ? { ...point } : point));
      }
    }
    draw();
    return () => cancelAnimationFrame(id);
  }, [width, data, preview, rate, lo, hi, hzTop, floor, windowMs, wh, sh, gain]);
  const at = (x: number) => lo + clamp(x / width, 0, 1) * (hi - lo);
  const pct = (t: number) => ((t - lo) / (hi - lo)) * 100 + "%";
  const limit = (10 ** (-gain / 20)).toPrecision(2).replace(/^0\./, ".");

  const y = hover ? Math.floor(hover.y - wh) : -1;
  const col = hover ? Math.floor((hover.x / width) * Math.min(width, 1600)) : 0;
  const level = powers.current?.[y * Math.min(width, 1600) + col];
  const coords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  return (
    <div className="ss-grid">
      <div className="axis">
        {wh > 0 && (
          <div style={{ height: wh }}>
            <span>{gain ? "+" + limit : "+1"}</span>
            <span>0</span>
            <span>{gain ? "−" + limit : "−1"}</span>
          </div>
        )}
        {sh > 0 && (
          <div style={{ height: sh }}>
            {[4, 3, 2, 1, 0].map((i) => (
              <span key={i}>{i ? hz((i * hzTop) / 4) : "Hz"}</span>
            ))}
          </div>
        )}
      </div>
      <div
        className="ss-plot"
        ref={host}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = coords(e).x;
        }}
        onPointerMove={(e) => {
          const pt = coords(e);
          setHover(pt);
          if (drag.current !== null && Math.abs(pt.x - drag.current) > 2) {
            const a = at(drag.current),
              b = at(pt.x);
            if (a !== b) onPick(Math.min(a, b), [Math.min(a, b), Math.max(a, b)]);
          }
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const x = coords(e).x;
          if (Math.abs(x - drag.current) <= 2) onPick(at(x), null);
          drag.current = null;
        }}
        onPointerCancel={() => {
          setHover(null);
          drag.current = null;
        }}
        onPointerLeave={() => setHover(null)}
      >
        {wh > 0 && <canvas aria-label={tr("wave")} ref={waveCanvas} style={{ height: wh }} />}
        {sh > 0 && <canvas aria-label={tr("spec")} ref={specCanvas} style={{ height: sh }} />}
        {preview && (
          <div className="ss-preview">
            {tr("preview")} · {progress}%
          </div>
        )}
        {selection && (
          <div
            className="ss-selection"
            style={{ left: pct(selection[0]), width: pct(selection[1] - selection[0] + lo) }}
          />
        )}
        <div className="ss-cursor" style={{ left: pct(cursor) }} />
        <div className="ss-hair" aria-hidden="true" />
        {hover && (
          <>
            <div className="ss-horizontal" aria-hidden="true" style={{ top: hover.y }} />
            <div
              className="ss-tip"
              style={{
                left: clamp(hover.x + 10, 0, Math.max(0, width - 202)),
                top: hover.y > 46 ? hover.y - 33 : hover.y + 14,
              }}
            >
              {clock(page + at(hover.x), hi - lo < 0.1 ? 6 : 3)}{" "}
              {preview
                ? tr("preview")
                : y >= 0 && y < sh
                  ? Math.round((1 - (y + 0.5) / sh) * hzTop) +
                    " Hz  " +
                    (Number.isFinite(level) ? level!.toFixed(1) + " dB" : "")
                  : y < 0 && y >= -wh
                    ? " · " + (data[Math.floor(at(hover.x) * rate)]?.toFixed(4) ?? "")
                    : ""}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
