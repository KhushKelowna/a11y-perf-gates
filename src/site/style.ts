/** The dashboard's styles and its one script, inlined so the page is a single request. */
export const CSS = `
:root{color-scheme:light;--surface:#ffffff;--panel:#f6f6f4;--line:#dcdcd7;--control:#767676;--text:#191919;--muted:#5c5c5c;--accent:#1b64be;--series:#257de0;--good:#0b6b1c;--bad:#b3261e;--warn:#7a4f00}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--surface:#191919;--panel:#232322;--line:#3b3b3a;--control:#8c8c8c;--text:#efefef;--muted:#b0b0b0;--accent:#84b9f3;--series:#338ced;--good:#5fd271;--bad:#ff8f88;--warn:#f5c04a}}
*{box-sizing:border-box}
body{margin:0;background:var(--surface);color:var(--text);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1120px;margin:0 auto;padding:40px 20px 64px}
a{color:var(--accent)}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px;border-radius:2px}
.skip{position:absolute;left:8px;top:-60px;background:var(--surface);padding:10px 14px;z-index:2}.skip:focus{top:8px}
h1{font-size:clamp(26px,5vw,38px);line-height:1.15;letter-spacing:-.02em;margin:0 0 12px;text-wrap:balance}
h2{font-size:21px;margin:44px 0 12px}
header p{max-width:70ch;margin:0 0 8px}
.note{color:var(--muted);font-size:14px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;padding:0;margin:0;list-style:none}
.tile{border:1px solid var(--line);border-radius:8px;padding:14px 16px;display:flex;flex-direction:column}
.tile h3{font-size:14px;font-weight:600;margin:0}.tile p{margin:0}.tile .value{font-size:30px;font-weight:650;line-height:1.3;font-variant-numeric:tabular-nums}
.tile .note{font-size:13px;margin-bottom:10px}.tile .status{margin-top:auto}
.status{font-size:14px;font-weight:600}.status.good{color:var(--good)}.status.bad{color:var(--bad)}.status.warn{color:var(--warn)}
.limits{background:var(--panel);border-radius:8px;padding:12px 16px;font-size:15px}
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:24px 20px;margin-bottom:20px}
figure{margin:0;min-width:0}figcaption{display:flex;flex-direction:column;line-height:1.35;margin-bottom:4px}figcaption .note{font-size:13px}
.chart{display:block;width:100%;height:auto;max-width:440px}
.chart .grid{stroke:var(--line);stroke-width:1}.chart .tick{fill:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
.chart .budget{stroke:var(--muted);stroke-width:1.5;stroke-dasharray:5 4}
.chart .line{fill:none;stroke:var(--series);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.chart .dot{fill:var(--series);stroke:var(--surface);stroke-width:2}.chart .now{r:5px}
.chart .hit{fill:transparent}.chart .cross,.chart .dot{pointer-events:none}.chart .cross{stroke:var(--muted);stroke-width:1;visibility:hidden}.chart .pt:hover .cross{visibility:visible}
#tip{position:fixed;z-index:3;pointer-events:none;max-width:300px;background:var(--text);color:var(--surface);padding:8px 10px;border-radius:6px;font-size:13px;line-height:1.4;white-space:pre-line}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px;margin-top:12px}
table{border-collapse:collapse;width:100%;min-width:680px;font-size:14px}th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}tbody tr:last-child td{border-bottom:0}
th{font-size:13px;color:var(--muted);font-weight:600;white-space:nowrap}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
code{font-size:13px;overflow-wrap:anywhere}
summary{cursor:pointer;color:var(--accent);padding:6px 0;width:fit-content}
footer{margin-top:48px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}
`;

/** Shows a point's values next to the pointer. The same values are in the table, so nothing depends on it. */
export const SCRIPT = `
const tip=document.getElementById("tip");
document.addEventListener("pointermove",(event)=>{
  const point=event.target instanceof Element?event.target.closest("[data-tip]"):null;
  tip.hidden=!point;
  if(!point)return;
  tip.textContent=point.getAttribute("data-tip");
  const box=tip.getBoundingClientRect();
  tip.style.left=Math.max(8,Math.min(innerWidth-box.width-8,event.clientX+14))+"px";
  tip.style.top=(event.clientY+18+box.height>innerHeight?event.clientY-box.height-12:event.clientY+18)+"px";
});
`;
