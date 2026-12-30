import { useState, useRef, useEffect } from "react";
import { useText } from "./i18n";
import type { Span } from "./plot";
import { clamp, clock } from "./dsp";

type Region = {
  page: number;
  view: Span;
  selection: Span | null;
  pick: (time: number, range: Span | null) => void;
};
export function Timeline({ page, view: [lo, hi], selection, pick }: Region) {
  const tr = useText();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ fixed: number; edge: number } | null>(null);
  const [width, resize] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([r]) => resize(r.contentRect.width));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const len = hi - lo;
  const percent = (t: number) => (100 * (t - lo)) / len + "%";
  const at = (e: React.PointerEvent<HTMLDivElement>) =>
    lo + len * clamp((e.clientX - e.currentTarget.getBoundingClientRect().left) / width, 0, 1);
  const bracketWidth = selection ? ((selection[1] - selection[0]) * width) / len : 0;
  const showDuration = bracketWidth > 92 && bracketWidth < width * 0.65;
  const spacing = (len * 84) / Math.max(1, width);
  const unit = 10 ** Math.floor(Math.log10(spacing));
  const step = ([1, 2, 5, 10].find((n) => n * unit >= spacing) ?? 10) * unit;
  const start = Math.ceil((page + lo) / step);
  const ticks = Math.max(0, Math.floor((page + hi) / step) - start + 1);
  return (
    <div
      className="ss-ruler"
      ref={ref}
      title={tr("help")}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const t = at(e);
        const edge =
          selection && (Math.min(...selection.map((v) => Math.abs(v - t))) * width) / len < 9
            ? Math.abs(selection[0] - t) < Math.abs(selection[1] - t)
              ? 0
              : 1
            : -1;
        drag.current = { fixed: selection && edge >= 0 ? selection[1 - edge] : t, edge };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const a = drag.current.fixed,
          b = at(e);
        if (a !== b && (drag.current.edge >= 0 || (Math.abs(a - b) * width) / len > 2))
          pick(Math.min(a, b), [Math.min(a, b), Math.max(a, b)]);
      }}
      onPointerUp={(e) => {
        const t = at(e);
        if (drag.current?.edge === -1 && (Math.abs(t - drag.current.fixed) * width) / len <= 2)
          pick(t, null);
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {Array.from({ length: ticks }, (_, i) => {
        const time = (start + i) * step;
        const x = ((time - page - lo) * width) / len;
        if (
          width - x < 66 ||
          (selection &&
            showDuration &&
            time - page >= selection[0] - (60 * len) / width &&
            time - page < selection[1])
        )
          return null;
        return (
          <span key={i} style={{ left: percent(time - page) }}>
            {clock(time, Math.max(1, -Math.floor(Math.log10(step))))}
          </span>
        );
      })}
      <div className="ss-hair" aria-hidden="true" />
      {selection && (
        <div
          className="ss-bracket"
          style={{
            left: percent(selection[0]),
            width: (100 * (selection[1] - selection[0])) / len + "%",
          }}
        >
          {showDuration && <b>{((selection[1] - selection[0]) * 1000).toFixed(2)} ms</b>}
        </div>
      )}
    </div>
  );
}

export function Interval({
  page,
  selection,
  view,
  span,
  pick,
  close,
}: Region & { span: number; close: () => void }) {
  const tr = useText();
  const [start, setStart] = useState((page + (selection ?? view)[0]).toFixed(6));
  const [end, setEnd] = useState((page + (selection ?? view)[1]).toFixed(6));
  const a = +start - page,
    b = +end - page;
  const valid =
    start !== "" &&
    end !== "" &&
    a >= -1e-6 &&
    clamp(a, 0, span) < clamp(b, 0, span) &&
    b <= span + 1e-6;
  return (
    <form
      className="ss-popup ss-interval ss-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) {
          const t = clamp(a, 0, span);
          pick(t, [t, clamp(b, 0, span)]);
          close();
        }
      }}
    >
      <label>
        {tr("start")}
        <input type="number" step="any" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label>
        {tr("end")}
        <input type="number" step="any" value={end} onChange={(e) => setEnd(e.target.value)} />
      </label>
      <button className="accent" disabled={!valid}>
        {tr("apply")}
      </button>
      {!valid && (
        <span role="alert" className="warn">
          {tr("invalid")}
        </span>
      )}
    </form>
  );
}
