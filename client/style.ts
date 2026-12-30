export const css = `
.scope-app{--line:#293443;--mint:#55e2c3;--muted:#98a9bb;display:block;position:relative;flex:1;min-width:0;min-height:0;height:100%;width:100%;overflow:auto;overscroll-behavior:contain;background:#10151d;color:#e2e9f2;outline:none;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans CJK SC",sans-serif;color-scheme:dark;container-type:inline-size;padding:0;box-sizing:border-box;text-align:left;user-select:text}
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
.scope-app .ss-grid{display:flex;min-width:0;user-select:none;line-height:1.1;background:#0a1019;color:#91a4ba;font-size:10px}
.scope-app .axis{width:38px;flex-shrink:0;padding-right:6px;text-align:right}
.scope-app .axis div{display:flex;flex-direction:column;justify-content:space-between;padding:4px 0}
.scope-app .ss-plot{position:relative;flex:1;min-width:0;overflow:hidden;cursor:crosshair;touch-action:none}
.scope-app .ss-plot canvas{display:block;position:relative;width:100%;background:#090e18}
.scope-app .ss-ruler{position:relative;overflow:hidden}
.scope-app .ss-ruler>span{position:absolute;top:7px;border-left:1px solid #435062;padding-left:3px}
.scope-app :is(.ss-selection,.ss-hair,.ss-cursor,.ss-tip){position:absolute;top:0;pointer-events:none;bottom:0}
.scope-app .ss-selection{background:#83adff20;border-inline:1px solid #a2daff}
.scope-app .ss-cursor{width:1px;background:white;box-shadow:0 0 4px #06111d}
.scope-app .ss-hair{left:var(--ss-hover,-4px);width:1px;background:#9ff9ff;box-shadow:0 0 3px #081421}
.scope-app .ss-horizontal{position:absolute;pointer-events:none;left:0;right:0;height:1px;background:#e5f5ff88}
.scope-app .ss-pan{padding:0 9px;display:flex;align-items:center;gap:7px}
.scope-app .ss-pan input[type=range]{flex:1;min-width:0}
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
.scope-app .ss-report label{white-space:nowrap}
.scope-app .ss-report input[aria-invalid=true]{border-color:#ffa891}
.scope-app .ss-report input{width:80px}
.scope-app .ss-table{overflow:auto;margin:7px 0}
.scope-app .ss-table table{width:100%;color:#dfeaf8;border-collapse:collapse;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.scope-app .ss-table :is(th,td){padding:4px 8px;border-bottom:1px solid #2a3a4b}
.scope-app .ss-table th:first-child{text-align:left}
.scope-app .ss-table thead{color:var(--muted);font-size:11px}
.scope-app .ss-note{font-size:11px;color:var(--muted);line-height:1.65}
.scope-app{--line:#303843;--muted:#a9b7c9;--panel:#161d27;--mono:ui-monospace,Menlo,"Liberation Mono",monospace;font-variant-numeric:tabular-nums}
.scope-app:focus-visible .ss-top{box-shadow:inset 0 -2px #7096b4}
.scope-app :is(.ss-top,.ss-tools,.ss-help,.ss-group,.pages,.ss-footer){position:relative;border-bottom:1px solid var(--line);padding:7px 15px}
.scope-app .ss-top{position:sticky;top:0;z-index:8;background:#191f29;padding-block:11px}
.scope-app .ss-controls{gap:10px}
.scope-app .ss-progress{display:flex;gap:22px;align-items:center;margin:8px 0 -4px;color:var(--muted);font-size:12px;white-space:nowrap}
.scope-app .ss-meter{display:flex;align-items:center;gap:8px;flex:1;min-width:0;color:#a7cfff}
.scope-app .ss-meter:nth-child(2){color:var(--mint)}
.scope-app .ss-meter b{font:12px var(--mono);width:4ch;text-align:right}
.scope-app .ss-meter span{flex:1;height:4px;border-radius:3px;overflow:hidden;background:#344252}
.scope-app .ss-meter i,.scope-app .ss-coverage i{display:block;background:currentColor;height:100%}
.scope-app .ss-progress[data-complete=true] .ss-completion{color:var(--mint)}
.scope-app .ss-coverage{position:absolute;bottom:0;inset-inline:0;height:3px;pointer-events:none;background:#344252;color:var(--mint)}
.scope-app .ss-coverage i{position:absolute}
.scope-app .ss-brand{margin-right:12px}
.scope-app .timer{font:18px var(--mono);letter-spacing:-.6px}
.scope-app :is(.ss-meta,.ss-note,.ss-footer,.pages,small){color:var(--muted);font-size:12px}
.scope-app .ss-top .pages{padding:7px 0 0;border:0}
.scope-app .pages input[type=range]{flex:1}
.scope-app .ss-browser{background:var(--panel);border-bottom:1px solid var(--line);padding:18px}
.scope-app .ss-tools,.scope-app .ss-help{min-height:48px}
.scope-app .ss-group{background:#202936}
.scope-app .ss-file{display:flex;gap:15px;align-items:center;min-width:0;flex:1}
.scope-app .ss-file strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scope-app .ss-meta{white-space:nowrap}
.scope-app .ss-tools:has(.ss-file)>.ss-fill{display:none}
.scope-app .ss-group .ss-file{justify-content:space-between}
.scope-app .ss-tools:has(.ss-all) .ss-meta{display:none}
.scope-app :is(.ss-views,.ss-zooms,.ss-settings-btn){display:flex;align-items:center;gap:4px}
.scope-app .ss-views{gap:1px;background:#0d141e;border:1px solid #364254;padding:2px;border-radius:6px}
.scope-app .ss-views button{height:25px;padding:2px 9px;color:var(--muted);background:none;border:none;border-radius:4px}
.scope-app .ss-views button:is(:hover,[aria-pressed=true]){background:#364352;color:white}
.scope-app .ss-scaling{border:0;background:#10151d}
.scope-app .ss-help{scroll-margin-top:var(--transport,53px);background:#1a2230;font-size:12px}
.scope-app .ss-range{background:#101722;color:#c6dbff;font-family:var(--mono)}
.scope-app .ss-duration{color:var(--muted)}
.scope-app .ss-compare{flex:1;min-width:0}
.scope-app .ss-strip{scroll-margin-top:calc(var(--transport,53px) + 34px)}
.scope-app :is(.ss-summary,.ss-results,.ss-first,.ss-max){display:flex;align-items:center;min-width:0;gap:8px}
.scope-app .ss-results{flex:1;gap:20px;padding-left:8px;color:#d0ddee}
.scope-app .ss-results span,.scope-app .ss-results b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scope-app .ss-summary b{font:600 14px Arial,sans-serif}
.scope-app .ss-summary strong{font:13px var(--mono)}
.scope-app .ss-summary select{max-width:145px}
.scope-app :is(.ss-first b,.ss-first strong,.ss-early){color:var(--mint)}
.scope-app :is(.ss-max b,.ss-max strong,.ss-high){color:#ffc477}
.scope-app .warn{color:#ff968e}
.scope-app :is(.ss-popup,.ss-play-options.open){background:#192330}
.scope-app .ss-popup{position:absolute;top:calc(100% - 3px);right:12px;z-index:6;max-width:calc(100% - 24px);padding:14px;background:#192330;border:1px solid #425168;border-radius:9px;box-shadow:0 12px 30px #02050a90;max-height:min(60vh,520px);overflow:auto;overscroll-behavior:contain}
.scope-app .ss-report{width:770px}
.scope-app .ss-settings .ss-zooms{display:none}
.scope-app .ss-settings{width:500px;gap:12px}
.scope-app .ss-interval{left:12px;right:auto}
.scope-app .ss-interval input{width:120px;margin-left:6px}
.scope-app .ss-note{line-height:1.6}
.scope-app :is(.ss-play-toggle,.ss-mini,.ss-small){display:none}
.scope-app :is(.ss-timeline,.ss-strip){--left:110px;--side:276px;display:grid;grid-template-columns:var(--left) minmax(0,1fr) var(--side);background:var(--panel);border-bottom:1px solid var(--line)}
.scope-app .ss-timeline{grid-template-columns:calc(var(--left) + 38px) minmax(0,1fr) var(--side);position:sticky;top:var(--transport,53px);z-index:3;height:32px;color:var(--muted);font-size:12px;background:#111720;align-items:center}
.scope-app .ss-timeline>span{padding-left:14px}
.scope-app .ss-side-head{padding:0 12px;text-align:center}
.scope-app .ss-side-head button{width:100%;display:flex;justify-content:space-between;align-items:center;background:none;border:0;padding:0 4px;color:#bfcfe5}
.scope-app .ss-ruler{height:100%;font:11px var(--mono);user-select:none;touch-action:none;cursor:crosshair}
.scope-app .ss-bracket{height:100%;position:absolute;border-inline:1px solid #a7c2ff;border-top:2px solid #a7c2ff;background:#739cff2b;display:flex;align-items:center;justify-content:center;white-space:nowrap}
.scope-app .ss-bracket b{color:#e5eeff;background:#273754;font-weight:normal;padding:4px}
.scope-app .ss-bracket:before,.scope-app .ss-bracket:after{content:"";position:absolute;top:-2px;height:11px;width:6px;border-radius:1px;background:#bbd0fa;cursor:ew-resize}
.scope-app .ss-bracket:before{left:-3px}
.scope-app .ss-bracket:after{right:-3px}
.scope-app .ss-strip{position:relative;min-height:140px}
.scope-app .ss-strip:not(.current) .ss-label{color:#b4bfd2;background:#121a25}
.scope-app .ss-readout .ss-read{white-space:nowrap}
.scope-app .ss-head{display:flex;flex-direction:column;justify-content:center;padding-left:11px;gap:7px;min-width:0}
.scope-app .ss-channel{height:28px}
.scope-app .ss-channel :is(select,b){max-width:72px;flex:1;font-weight:bold;font-size:14px;border:0;background:#161d27;padding:0}
.scope-app .ss-head .ss-row{flex-wrap:nowrap;gap:0;justify-content:space-between}
.scope-app .ss-label{display:inline-flex;align-items:center;gap:6px;color:var(--muted)}
.scope-app .current .ss-label{background:#293b50;color:#e7f4ff;border-color:#455c75}
.scope-app .ss-x{background:none;border-color:transparent;color:var(--muted);min-width:24px;width:26px;font-size:15px;padding:0}
.scope-app .ss-tag{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:18px}
.scope-app .ss-grid{align-items:center;font-family:var(--mono)}
.scope-app .axis div{padding-block:2px}
.scope-app .ss-loading{min-width:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center;background:#18212d;color:var(--muted);font-size:12px;gap:10px}
.scope-app .ss-loading>*{margin:0 14px}
.scope-app .ss-loading progress{width:calc(100% - 28px);accent-color:var(--mint)}
.scope-app .ss-preview{position:absolute;top:4px;right:5px;background:#0b1528eb;color:#c3d6ed;border:1px solid #53677d;border-radius:4px;padding:3px 6px;font:11px var(--mono);pointer-events:none}
.scope-app .ss-state{align-self:center;grid-column:2/-1;text-align:center;overflow-wrap:anywhere}
.scope-app .levels{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:6px;background:#18212d;padding:6px 14px;border-left:1px solid #324050;color:var(--muted);font-size:11px}
.scope-app .ss-stats{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.scope-app .ss-stats b{color:white;font:13px var(--mono)}
.scope-app .levels:not(.measured) .ss-rms{width:100%;font-size:13px;order:-1}
.scope-app .levels:not(.measured) .ss-rms b{font-size:17px}
.scope-app .measured .ss-stats :is(.ss-count,.ss-rms,.ss-full){display:none}
.scope-app .measured .ss-stats b{font-size:11px}
.scope-app .ss-readout{display:grid;gap:7px}
.scope-app .ss-read{display:grid;grid-template-columns:auto 1fr auto;align-items:baseline;font-size:12px;gap:4px}
.scope-app .ss-read b{justify-self:end;font:14px var(--mono);color:#e7ecf4;white-space:nowrap}
.scope-app .ss-read b.ss-early{color:var(--mint)}
.scope-app .ss-read b.ss-high{color:#ffc477}
.scope-app .ss-read small{grid-column:3;text-align:right;min-width:82px;font:12px var(--mono)}
.scope-app .ss-bar{position:relative;background:#324050;height:4px;border-radius:3px;margin-bottom:3px;color:#9cafd0}
.scope-app .ss-bar i{position:absolute;left:0;height:4px;border-radius:3px;background:currentColor}
.scope-app .ss-bar.zero:after{content:"";position:absolute;height:10px;width:1px;top:-3px;left:50%;background:#c7d4e8}
.scope-app .ss-footer{min-height:34px;gap:12px;border:0}
.scope-app .ss-scale{height:7px;width:70px;border-radius:2px}
  .scope-app.ss-hide-side :is(.ss-strip,.ss-timeline){--side:0px}
  .scope-app.ss-hide-side .ss-side-head,.scope-app.ss-hide-side .ss-tag,.scope-app.ss-hide-side .ss-readout{display:none}
  .scope-app.ss-hide-side .ss-mini{display:block;font:12px var(--mono)}
  .scope-app.ss-hide-side .levels{font-size:10px;position:absolute;bottom:0;left:0;padding:0 0 4px 10px;width:var(--left);background:none;border:0}
  .scope-app.ss-hide-side .levels.measured .ss-peak,.scope-app.ss-hide-side .levels .ss-count,.scope-app.ss-hide-side .levels .ss-full{display:none}
  .scope-app.ss-hide-side .ss-stats{gap:1px 4px}
  .scope-app.ss-hide-side .levels:not(.measured) .ss-rms,.scope-app.ss-hide-side .levels .ss-stats b,.scope-app.ss-hide-side .levels:not(.measured) .ss-rms b{font-size:11px}
  .scope-app.ss-hide-side .ss-head{justify-content:flex-start;padding-top:8px;gap:4px}
@container (max-width:960px){
  .scope-app :is(.ss-strip,.ss-timeline){--side:0px}
  .scope-app .ss-side-head,.scope-app .ss-tag,.scope-app .ss-readout{display:none}
  .scope-app .ss-mini{display:block;font:12px var(--mono)}
  .scope-app .levels{font-size:10px;position:absolute;bottom:0;left:0;padding:0 0 4px 10px;width:var(--left);background:none;border:0}
  .scope-app .levels.measured .ss-peak,.scope-app .levels .ss-count,.scope-app .levels .ss-full{display:none}
  .scope-app .ss-stats{gap:1px 4px}
  .scope-app .levels:not(.measured) .ss-rms,.scope-app .levels .ss-stats b,.scope-app .levels:not(.measured) .ss-rms b{font-size:11px}
  .scope-app .ss-head{justify-content:flex-start;padding-top:8px;gap:4px}
 .scope-app :is(.ss-side-choice,.ss-meta,.ss-long,.ss-play-options,.ss-duration,.ss-results strong,.ss-subtitle){display:none}
 .scope-app :is(.ss-small,.ss-play-toggle){display:inline-block}
 .scope-app .ss-files-info{width:100%}
 .scope-app .ss-files-info .ss-file{flex-wrap:wrap;gap:5px}
 .scope-app .ss-files-info .ss-meta{display:block}
 .scope-app .ss-controls .ss-play-options.open{display:flex;position:absolute;top:100%;right:10px;z-index:9;padding:14px;border-radius:6px;box-shadow:0 8px 20px #0008}
 .scope-app .ss-file{flex:1}
 .scope-app .ss-tools>.ss-fill{display:none}
 .scope-app .ss-results{gap:9px;padding:0}
 .scope-app :is(.ss-max,.ss-first){gap:4px}
 .scope-app .ss-summary select{max-width:100px}
 .scope-app .ss-footer{gap:8px}
}
@container (max-width:720px){
 .scope-app .ss-progress{gap:12px;font-size:11px}
 .scope-app .ss-meter{gap:4px}
 .scope-app .ss-meter b{font-size:11px}
 .scope-app :is(.ss-brand,.timer small,.ss-zooms){display:none}
 .scope-app :is(.ss-top,.ss-tools,.ss-group,.ss-help,.ss-footer){padding-inline:10px}
 .scope-app .ss-row{gap:5px}
 .scope-app :is(button,select){padding-inline:6px}
 .scope-app .ss-views button{padding-inline:6px}
 .scope-app .ss-help{font-size:11px}
 .scope-app .ss-range{font-size:11px;padding-inline:4px}
 .scope-app .ss-results{gap:6px}
 .scope-app .ss-summary b{font-size:12px}
 .scope-app .ss-help:has(.ss-summary select) .ss-compare{flex-basis:100%}
 .scope-app .timer{font-size:15px}
 .scope-app .ss-controls>svg{width:21px}
 .scope-app .ss-tools:has(.ss-all) .ss-file{flex:1 0 110px}
 .scope-app .ss-tools:has(.ss-all) .ss-views{order:2}
 .scope-app .ss-tools:has(.ss-all) .ss-settings-btn{order:3}
 .scope-app .ss-settings .ss-zooms{display:flex}
 .scope-app .ss-note{font-size:11px}
 .scope-app .ss-table :is(th,td){padding:4px}
}
@container (max-width:490px){
 .scope-app .ss-progress{gap:6px}
 .scope-app .ss-meter{flex-wrap:wrap;flex:0 1 auto;justify-content:space-between}
 .scope-app .ss-meter span{flex-basis:100%}
 .scope-app .ss-progress>span{margin-left:auto}
 .scope-app .ss-controls>svg{display:none}
 .scope-app .ss-results{gap:4px}
 .scope-app .ss-summary{gap:3px}
 .scope-app .ss-controls{gap:3px}
 .scope-app .ss-help .ss-range{letter-spacing:-.7px}
}
`;
