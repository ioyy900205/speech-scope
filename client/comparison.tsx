import { useEffect, useRef, useState } from "react";
import type { RpcInput } from "@getpaseo/plugin";
import type { AudioInfo, Measurement, measureRpc } from "../shared/audio";
import { useText } from "./i18n";
import type { Span } from "./plot";

export type Measure = (input: RpcInput<typeof measureRpc>) => Promise<Measurement>;
type FileInfo = AudioInfo & { group: number };
type Props = {
  files: FileInfo[];
  file: FileInfo;
  choose: (group: number) => void;
  page: number;
  selection: Span | null;
  measure: Measure;
};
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
export function Comparison({ files, file, choose, page, selection, measure }: Props) {
  const tr = useText();
  const [expanded, expand] = useState(false);
  const [ref, setRef] = useState(0),
    [lagMs, setLag] = useState(5),
    [hz, setHz] = useState<string>();
  const reference = ref < file.channels ? ref : 0;
  const maxHz = Math.min(384000, Math.ceil(file.rate / 2) - 1);
  const inputHz = hz ?? String(Math.min(1000, Math.floor(file.rate / 4)));
  const frequency = Number(inputHz);
  const validHz = Number.isInteger(frequency) && frequency >= 1 && frequency <= maxHz;
  const [state, set] = useState<{ key: string; result?: Measurement; error?: string }>();
  const rpc = useRef(measure);
  rpc.current = measure;
  const a = Math.round((selection?.[0] ?? 0) * file.rate);
  const start = page + a / file.rate;
  const count = Math.round((selection?.[1] ?? 0) * file.rate) - a;
  const key = [file.group, start, count, reference, lagMs, frequency].join("/");
  const valid = count > 0 && start < file.duration;
  useEffect(() => {
    if (!valid || !validHz) return;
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
  return (
    <div className="ss-compare">
      <div className="ss-row ss-summary">
        {files.length > 1 ? (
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
        ) : (
          <span className="ss-source" title={file.path}>
            {basename(file.path)} · {file.channels} ch
          </span>
        )}
        {!validHz ? (
          <span className="warn">
            {tr("phaseAt")} · 1–{maxHz} Hz
          </span>
        ) : !selection ? (
          <span>{tr("dragCompare")}</span>
        ) : !valid ? (
          <span>{tr("empty")}</span>
        ) : current?.error ? (
          <span className="warn">{current.error}</span>
        ) : !result ? (
          <span>{tr("measuring")}</span>
        ) : !result.count ? (
          <span>{tr("empty")}</span>
        ) : (
          <>
            <span className="ss-first">
              {partial ? tr("partial") : tr("earliest")} <b title={first}>{first}</b>
            </span>
            <span className="ss-max">
              {tr("strongest")} <b title={energy}>{energy}</b>
            </span>
            {result.count < count && <span className="warn">{tr("clippedTime")}</span>}
          </>
        )}
        <span className="ss-fill" />
        <button
          className={expanded ? "on" : ""}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {tr("compare")} {expanded ? "▴" : "▾"}
        </button>
      </div>
      {expanded && (
        <div className="ss-report">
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
            {result && (
              <small>
                {tr("actualBin")} {result.frequency.toFixed(1)} Hz · ±
                {((result.maxLag * 1000) / file.rate).toFixed(2)} ms · {result.count.toLocaleString()}{" "}
                {tr("samples")}
              </small>
            )}
          </div>
          {valid && !current && (
            <div aria-hidden="true" style={{ height: 14 + 26 * (file.channels + 1) }} />
          )}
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
                  {rows.map((row, i) => {
                    const early = row.lead !== null && leads.length > 1 && bestLead - row.lead <= 0.5;
                    const high = strongest > 0 && 10 * Math.log10(strongest / row.energy) <= 0.05;
                    return (
                      <tr key={i}>
                        <th>{ch(i)}</th>
                        <td className={early ? "ss-early" : ""}>
                          {row.status === "ok" && row.lead !== null
                            ? signed((row.lead * 1000) / file.rate, 4) + " ms"
                            : tr(row.status)}
                          {row.inverted && <small> · {tr("inverse")}</small>}
                        </td>
                        <td>{row.lead === null ? "—" : signed(row.lead, 2)}</td>
                        <td>{row.phase === null ? "—" : signed(row.phase, 1) + "°"}</td>
                        <td className={high ? "ss-high" : ""}>{db(row.energy / result.count)}</td>
                        <td>{strongest ? db(row.energy / strongest) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="ss-note">
            {tr("signNote")} {tr("energyNote")}
          </div>
          <div className="ss-note">{tr("measureNote")}</div>
        </div>
      )}
    </div>
  );
}
