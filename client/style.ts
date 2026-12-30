export const css = `
.scope-app{--line:#293443;--mint:#55e2c3;--muted:#98a9bb;display:block;position:relative;flex:1;min-width:0;min-height:0;height:100%;width:100%;overflow:auto;overscroll-behavior:contain;background:#0c1119;color:#e2e9f2;outline:none;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans CJK SC",sans-serif;color-scheme:dark;container-type:inline-size;padding:0 16px 18px;box-sizing:border-box;text-align:left;user-select:text}
.scope-app *{box-sizing:border-box}
.scope-app .ss-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.scope-app .ss-fill{flex:1;min-width:0}
.scope-app :is(button,input,select){margin:0;font:inherit;font-size:12px;line-height:1.4;color:#dbe6ef;background:#1b2532;border:1px solid #304052;border-radius:6px;padding:5px 9px;height:30px;min-width:28px;cursor:pointer;white-space:nowrap}
.scope-app :is(select,button):hover:not(:disabled){background:#2b3b4c;border-color:#597086}
.scope-app :is(button,input,select):focus-visible{outline:2px solid var(--mint);outline-offset:1px}
.scope-app :is(input:not([type=range])){background:#0b121c;cursor:text;user-select:text;font-family:ui-monospace,Menlo,monospace}
.scope-app input[type=range]{width:72px;height:16px;padding:0;border:none;accent-color:var(--mint)}
.scope-app button:disabled{opacity:.42;cursor:default}
.scope-app button:is(.accent,.on){color:var(--mint);background:#113632;border-color:#22594e}
.scope-app button.play{background:var(--mint);border-color:var(--mint);color:#0a2422;font-weight:700;padding:5px 14px}
.scope-app button.play:hover:not(:disabled){background:#8df2d9}
.scope-app .ss-brand{font-size:17px;letter-spacing:-.5px}
.scope-app .ss-sub,.scope-app p{color:var(--muted)}
.scope-app .ss-top{position:sticky;top:0;z-index:5;padding:14px 0 12px;background:#0c1119;border-bottom:1px solid var(--line)}
.scope-app .ss-controls,.scope-app .pages{margin-top:12px}
.scope-app .pages{color:var(--muted);font-size:12px}
.scope-app .pages input{flex:1}
.scope-app .timer,.scope-app .levels,.scope-app .ss-meta,.scope-app .ss-help,.scope-app .ss-grid,.scope-app .pages span{font-family:ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums}
.scope-app .timer{color:var(--mint);font-size:17px;margin-left:5px}
.scope-app small{color:var(--muted);font-size:11px}
.scope-app .ss-tools{padding:14px 0 7px;color:var(--muted);font-size:11px}
.scope-app .ss-scale{height:9px;width:64px;border-radius:3px}
.scope-app .ss-help{font-size:11px;min-height:30px;color:var(--muted);margin:0 0 6px}
.scope-app .ss-help b{color:var(--mint)}
.scope-app .ss-strip,.scope-app .ss-browser{background:#131b26;border:1px solid var(--line);border-radius:10px;overflow:hidden;margin:0 0 13px}
.scope-app .ss-strip.current{border-color:color-mix(in srgb,var(--track) 65%,transparent)}
.scope-app .ss-head{padding:9px 10px;gap:6px}
.scope-app .ss-head strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:95px;font-weight:600}
.scope-app .ss-meta{color:var(--muted);font-size:11px}
.scope-app .ss-label{display:inline-flex;gap:5px;align-items:center;font-weight:bold;color:var(--muted);background:transparent}
.scope-app .current .ss-label{border-color:var(--track);color:#081b22;background:var(--track)}
.scope-app .ss-bottom{font-size:11px;color:var(--muted);padding-right:12px}
.scope-app .levels{font-size:11px;color:var(--muted);gap:18px;padding:7px 12px 8px 43px}
.scope-app .levels b{color:#e1e9f0;font-weight:500}
.scope-app .ss-state{text-align:center;color:var(--muted);padding:32px 10px}
.scope-app .ss-grid{display:flex;padding-right:10px;user-select:none;line-height:1.1;background:#0a1019;color:#91a4ba;font-size:10px}
.scope-app .axis{width:42px;padding-right:6px;text-align:right}
.scope-app .axis div{display:flex;flex-direction:column;justify-content:space-between;padding:4px 0}
.scope-app .ss-plot{position:relative;flex:1;min-width:0;overflow:hidden;cursor:crosshair;touch-action:none}
.scope-app .ss-plot canvas{display:block;position:relative;width:100%;background:#090e18}
.scope-app .ss-ruler{position:relative;overflow:hidden}
.scope-app .ss-ruler span{position:absolute;top:5px;border-left:1px solid #435062;padding-left:3px}
.scope-app :is(.ss-selection,.ss-hair,.ss-cursor,.ss-tip){position:absolute;top:0;pointer-events:none;bottom:0}
.scope-app .ss-selection{background:#8fd4ff30;border-inline:1px solid #a2daff}
.scope-app .ss-cursor{width:1px;background:white;box-shadow:0 0 4px #06111d}
.scope-app .ss-hair{width:1px;background:#ffffff72}
.scope-app .ss-tip{background:#0c1221eb;color:white;padding:6px;border-radius:4px;font-size:11px;bottom:auto;white-space:nowrap}
.scope-app .ss-error,.scope-app .warn{color:#ffa891}
.scope-app .ss-error{background:#381e23;padding:9px 12px;border-radius:6px;margin:10px 0;word-break:break-word}
.scope-app .ss-browser{padding:15px;margin-top:12px}
.scope-app .ss-browser h2{font-size:18px;margin:0 0 5px}
.scope-app .ss-browser p{margin:5px 0 18px;font-size:13px}
.scope-app .filter,.scope-app .ss-raw{margin-top:9px;font-size:12px;color:var(--muted)}
.scope-app .ss-raw input{width:78px}
.scope-app .ss-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:3px;max-height:47vh;overflow:auto;margin-top:12px}
.scope-app .ss-list button{background:transparent;border:0;display:flex;gap:9px;align-items:center;text-align:left;height:32px}
.scope-app .ss-list span:first-child{color:var(--mint)}
.scope-app .ss-list span.ss-fill{text-overflow:ellipsis;overflow:hidden}
.scope-app .ss-subtitle{font-size:12px;color:var(--muted)}
.scope-app.ss-compact .ss-strip{margin-bottom:6px}
.scope-app.ss-compact .ss-head{padding:3px 8px}
.scope-app.ss-compact .ss-head :is(button,select){height:24px;padding-block:2px}
.scope-app.ss-compact .axis div{padding-block:1px}
.scope-app.ss-compact .ss-ruler span{top:3px}
.scope-app.ss-compact .levels{padding-block:2px}
.scope-app.ss-compact .ss-tools{padding-block:6px}
.scope-app.ss-compact .ss-help{margin:0;min-height:22px}
.scope-app .ss-compare{font-size:12px;color:#adbed0;background:#141f2d;border-radius:7px;margin-top:9px;padding:5px 9px}
.scope-app .ss-summary{gap:12px}
.scope-app .ss-summary :is(select,.ss-source){max-width:180px}
.scope-app .ss-source{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.scope-app .ss-summary :is(.ss-first,.ss-max){display:flex;gap:6px;align-items:center;max-width:100%}
.scope-app .ss-summary b{display:block;max-width:22ch;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px}
.scope-app :is(.ss-first b,.ss-early){color:var(--mint)}
.scope-app :is(.ss-max b,.ss-high){color:#ffca77}
.scope-app .ss-report{max-height:min(36vh,350px);overflow:auto;padding:7px 3px 4px}
.scope-app .ss-report label{white-space:nowrap}
.scope-app .ss-report input[aria-invalid=true]{border-color:#ffa891}
@media (max-height:620px){.scope-app .ss-top:has(.ss-report){position:static}}
.scope-app .ss-report input{width:80px}
.scope-app .ss-table{overflow:auto;margin:7px 0}
.scope-app .ss-table table{width:100%;color:#dfeaf8;border-collapse:collapse;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.scope-app .ss-table :is(th,td){padding:4px 8px;border-bottom:1px solid #2a3a4b}
.scope-app .ss-table th:first-child{text-align:left}
.scope-app .ss-table thead{color:var(--muted);font-size:11px}
.scope-app .ss-note{font-size:11px;color:var(--muted);line-height:1.65}
@container (max-width:720px){.scope-app .ss-meta{order:5;flex-basis:100%}.scope-app .levels{gap:10px;padding-left:10px}.scope-app .ss-row{gap:5px}.scope-app .timer{font-size:14px}.scope-app .timer small,.scope-app .ss-sub{display:none}.scope-app :is(button,select){padding-inline:6px}.scope-app .ss-top{padding-top:8px}.scope-app .ss-scale{width:36px}.scope-app .ss-bottom{padding-bottom:4px;padding-left:8px}.scope-app .levels{padding:4px 0 0}.scope-app .ss-controls input[type=range]{width:50px}}
`;
