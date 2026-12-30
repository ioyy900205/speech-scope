import { useEffect, useRef, useState } from "react";
import type { RpcInput } from "@getpaseo/plugin";
import type { AudioInfo, Measurement, measureRpc } from "../shared/audio";
import { useText } from "./i18n";
import type { Span } from "./plot";

export type Measure = (input: RpcInput<typeof measureRpc>) => Promise<Measurement>;
type FileInfo = AudioInfo & { group: number };
const ch = (i: number) => "CH " + (i + 1);
const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const signed = (x: number, digits: number) =>
  (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits).replace(/^(?!-)(?!0(?:\.0+)?$)/, "+");
const db = (v: number) => (v > 0 ? (10 * Math.log10(v)).toFixed(2) : "−∞");
function winners(values: number[], tolerance: number) {
  const top = Math.max(...values);
  const ids = values.flatMap((v, i) => (top - v <= tolerance ? [i] : []));
  return ids.map(ch).join(" / ");
}
export function useAnalysis(
  file: FileInfo | undefined,
  page: number,
  selection: Span | null,
  measure: Measure,
) {
  const rate = file?.rate ?? 1;
  const tr = useText();

  const [ref, setRef] = useState(0),
    [lagMs, setLag] = useState(5),
    [hz, setHz] = useState<string>();
  const reference = ref < (file?.channels ?? 0) ? ref : 0;
  const maxHz = Math.min(384000, Math.ceil(rate / 2) - 1);
  const inputHz = hz ?? String(Math.min(1000, Math.floor(rate / 4)));
  const frequency = Number(inputHz);
  const validHz = Number.isInteger(frequency) && frequency >= 1 && frequency <= maxHz;
  const [state, set] = useState<{ key: string; result?: Measurement; error?: string }>();
  const rpc = useRef(measure);
  rpc.current = measure;
  const a = Math.round((selection?.[0] ?? 0) * rate);
  const start = page + a / rate;
  const count = Math.round((selection?.[1] ?? 0) * rate) - a;
  const key = [file?.group, start, count, reference, lagMs, frequency].join("/");
  const valid = file && count > 0 && start < file.duration;
  useEffect(() => {
    if (!file || !valid || !validHz) return;
    let cancelled = false;
    const timeout = setTimeout(() => {
      rpc
        .current({
          path: file.path,
          raw: file.raw,
          stamp: file.stamp,
          start,
          count,
          reference,
          lagMs,
          frequency,
        })
        .then((result) => {
          if (!cancelled) set({ key, result });
        })
        .catch((e) => {
          if (!cancelled) set({ key, error: e instanceof Error ? e.message : String(e) });
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [key, valid, validHz]);
  const current = valid && validHz && state?.key === key ? state : undefined;
  const result = current?.result;
  const rows = result?.rows ?? [];
  const strongest = Math.max(...rows.map((r) => r.energy));
  const energy =
    strongest > 0
      ? winners(
          rows.map((r) => 10 * Math.log10(r.energy)),
          0.05,
        )
      : "—";
  const leads = rows.flatMap((r) => (r.lead === null ? [] : [r.lead]));
  const bestLead = Math.max(...leads);
  const first =
    leads.length > 1
      ? winners(
          rows.map((r) => r.lead ?? -Infinity),
          0.5,
        )
      : tr("unknown");
  const partial = leads.length > 1 && leads.length < rows.length;
  const radius = Math.max(1, ...leads.map(Math.abs));
  const readings = rows.map((row) => {
    const early = row.lead !== null && leads.length > 1 && bestLead - row.lead <= 0.5;
    const high = strongest > 0 && 10 * Math.log10(strongest / row.energy) <= 0.05;
    const relative = strongest ? 10 * Math.log10(row.energy / strongest) : -Infinity;
    return {
      ...row,
      early,
      high,
      tag: [
        row.status === "reference" ? tr("reference") : "",
        early ? tr(partial ? "partial" : "earliest") : "",
        high ? tr("strongest") : "",
      ]
        .filter(Boolean)
        .join(" · "),
      time: row.lead === null ? tr(row.status) : signed((row.lead * 1000) / rate, 4) + " ms",
      points: row.lead === null ? "—" : signed(row.lead, 2),
      angle: row.phase === null ? "—" : signed(row.phase, 1) + "°",
      rms: db(row.energy / (result?.count || 1)),
      delta: strongest ? db(row.energy / strongest) : "—",
      position: ((row.lead ?? 0) / radius) * 50,
      width: Math.max(0, 100 + (relative * 100) / 60),
    };
  });
  return {
    rate,
    selection,
    validHz,
    maxHz,
    inputHz,
    setHz,
    reference,
    setRef,
    lagMs,
    setLag,
    valid,
    current,
    result,
    count,
    partial,
    first,
    energy,
    readings,
    radius,
    leadText: leads.length > 1 ? signed((bestLead * 1000) / rate, 3) + " ms" : "",
    energyText: strongest > 0 ? db(strongest / (result?.count || 1)) + " dBFS" : "",
  };
}
export type Analysis = ReturnType<typeof useAnalysis>;
export type Reading = Analysis["readings"][number];
export function Readout({ row, radius }: { row: Reading; radius: number }) {
  const tr = useText();
  return (
    <div className="ss-readout">
      <div className="ss-read">
        <span>{tr("delay")}</span>
        <b className={row.early ? "ss-early" : ""}>{row.time}</b>
        <small>{row.lead === null ? "" : row.points + " " + tr("sampleUnit")}</small>
      </div>
      <div className="ss-bar zero" title={"±" + radius.toFixed(2) + " " + tr("samples")}>
        <i
          className={row.early ? "ss-early" : ""}
          style={{ left: 50 + Math.min(0, row.position) + "%", width: Math.abs(row.position) + "%" }}
        />
      </div>
      <div className="ss-read">
        <span>RMS</span>
        <b className={row.high ? "ss-high" : ""}>{row.rms} dBFS</b>
        <small>{row.delta} dB</small>
      </div>
      <div className="ss-bar" title="Δ dB  −60 … 0">
        <i className={row.high ? "ss-high" : ""} style={{ width: row.width + "%" }} />
      </div>
      <div className="ss-read">
        <span>{tr("phaseAngle")}</span>
        {row.inverted && <strong className="warn">{tr("inverse")}</strong>}
        <small>{row.angle}</small>
      </div>
    </div>
  );
}
export function Comparison({
  files,
  file,
  choose,
  analysis,
  expanded,
  expand,
}: {
  files: FileInfo[];
  file: FileInfo;
  choose: (id: number) => void;
  analysis: Analysis;
  expanded: boolean;
  expand: (open: boolean) => void;
}) {
  const tr = useText();
  const {
    selection,
    validHz,
    maxHz,
    inputHz,
    setHz,
    reference,
    setRef,
    lagMs,
    setLag,
    valid,
    current,
    result,
    count,
    partial,
    first,
    energy,
    readings,
    rate,
  } = analysis;
  return (
    <div className="ss-compare">
      <div className="ss-row ss-summary">
        {files.length > 1 && (
          <select
            value={file.group}
            aria-label={tr("analysisFile")}
            onChange={(e) => choose(+e.target.value)}
          >
            {files.map((f) => (
              <option key={f.group} value={f.group}>
                {basename(f.path)}
              </option>
            ))}
          </select>
        )}
        <div className="ss-results" role="status" aria-live="polite">
          {!validHz ? (
            <span className="warn">
              {tr("phaseAt")} · 1–{maxHz} Hz
            </span>
          ) : !selection ? (
            <span title={tr("dragCompare")}>{tr("dragCompare")}</span>
          ) : !valid ? (
            <span>{tr("empty")}</span>
          ) : current?.error ? (
            <span className="warn" title={current.error}>
              {current.error}
            </span>
          ) : !result ? (
            <span>{tr("measuring")}</span>
          ) : !result.count ? (
            <span>{tr("empty")}</span>
          ) : (
            <>
              <span className="ss-first">
                {partial ? tr("partial") : tr("earliest")} <b title={first}>{first}</b>
                <strong>{analysis.leadText}</strong>
              </span>
              <span className="ss-max">
                {tr("strongest")} <b title={energy}>{energy}</b>
                <strong>{analysis.energyText}</strong>
              </span>
              {result.count < count && <span className="warn">{tr("clippedTime")}</span>}
            </>
          )}
        </div>
        <button
          className={expanded ? "on" : "accent"}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <span className="ss-long">{tr("compare")}</span>
          <span className="ss-small">{tr("details")}</span> {expanded ? "▴" : "▾"}
        </button>
      </div>
      {expanded && (
        <div className="ss-report ss-popup">
          <div className="ss-row">
            <label>
              {tr("reference")}{" "}
              <select value={reference} onChange={(e) => setRef(+e.target.value)}>
                {Array.from({ length: file.channels }, (_, i) => (
                  <option key={i} value={i}>
                    {ch(i)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("limit")}{" "}
              <select value={lagMs} onChange={(e) => setLag(+e.target.value)}>
                {[1, 2, 5, 10, 20, 50].map((ms) => (
                  <option key={ms} value={ms}>
                    ±{ms} ms
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("phaseAt")}{" "}
              <input
                aria-label={tr("phaseAt")}
                type="number"
                min={1}
                max={maxHz}
                aria-invalid={!validHz}
                value={inputHz}
                onChange={(e) => setHz(e.target.value)}
              />{" "}
              Hz
            </label>
            {!validHz && <span className="warn">1–{maxHz} Hz</span>}
            {result && (
              <small>
                {tr("actualBin")} {result.frequency.toFixed(1)} Hz · ±
                {((result.maxLag * 1000) / rate).toFixed(2)} ms · {result.count.toLocaleString()}{" "}
                {tr("samples")}
              </small>
            )}
          </div>
          {result && result.count > 0 && (
            <div className="ss-table">
              <table>
                <thead>
                  <tr>
                    <th>{tr("channel")}</th>
                    <th>{tr("arrival")}</th>
                    <th>{tr("samples")}</th>
                    <th>{tr("phaseAngle")}</th>
                    <th>RMS · dBFS</th>
                    <th>Δ dB</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((row, i) => (
                    <tr key={i}>
                      <th>{ch(i)}</th>
                      <td className={row.early ? "ss-early" : ""}>
                        {row.status === "reference" ? tr("reference") : row.time}{" "}
                        {row.inverted && <small className="warn">{tr("inverse")}</small>}
                      </td>
                      <td>{row.points}</td>
                      <td>{row.angle}</td>
                      <td className={row.high ? "ss-high" : ""}>{row.rms}</td>
                      <td>{row.delta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {current?.error && <p className="warn">{current.error}</p>}
          <div className="ss-note">
            {tr("signNote")} {tr("energyNote")}
          </div>
          <div className="ss-note">{tr("measureNote")}</div>
        </div>
      )}
    </div>
  );
}
