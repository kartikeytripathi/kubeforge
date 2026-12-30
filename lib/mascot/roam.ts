// Cuddle wandering along the bottom of a page like a real cat: walks to a
// random spot at a speed matched to its stride, stops, idles (looks around,
// tail swish) while saying something, then wanders on. Loops forever while the
// page is open. Self-contained HTML + CSS + a tiny inline script (the site CSP
// allows inline scripts), so it works on the Edge maintenance page.
//
// Assets: animated, transparent WebPs in public/mascot/ (side view, facing right).

export type RoamOptions = {
  walkSrc: string;
  idleSrc: string;
  /** Intrinsic size of the sprites (both clips share the same box). */
  width: number;
  height: number;
  /** How fast the paws move in the walk clip, in sprite-heights per second. */
  strideSpeed: number;
  alt: string;
  lines?: string[];
};

const DEFAULT_LINES = [
  "Hi, I'm Cuddle! 👋",
  "Rebuilding the labs 🔧",
  "Your progress is safe 💾",
  "I'll guide you when we're back!",
  "kubectl get cuddles 🐾",
];

export const ROAM_CSS = `
html,body{overflow-x:clip}
body{position:relative;padding-bottom:240px}
.roam{--h:150px;position:absolute;left:0;bottom:16px;height:var(--h);pointer-events:none;will-change:transform}
.roam .sprite{position:relative;height:100%}
.roam .sprite img{display:block;height:100%;width:auto}
.roam .sprite .idle{position:absolute;left:0;top:0}
.roam[data-mode=walk] .idle,.roam[data-mode=idle] .walk{visibility:hidden}
.roam[data-dir=left] .sprite{transform:scaleX(-1)}
.roam .say{position:absolute;bottom:calc(100% + 4px);left:50%;transform:translate(-50%,6px);
      white-space:nowrap;opacity:0;transition:opacity .35s,transform .35s;
      background:#161b22;border:1px solid #2d333b;border-radius:12px;padding:8px 12px;font-size:13px;color:#e8e8e8}
.roam .say.on{opacity:1;transform:translate(-50%,0)}
@media (max-width:480px){.roam{--h:110px}.roam .say{font-size:12px}body{padding-bottom:190px}}
`;

export function roamHtml(o: RoamOptions): string {
  const lines = JSON.stringify(o.lines ?? DEFAULT_LINES);
  return `<div class="roam" id="cuddle" data-mode="idle" data-dir="right">
  <div class="say" id="cuddle-say"></div>
  <div class="sprite">
    <img class="walk" src="${o.walkSrc}" width="${o.width}" height="${o.height}" alt="" decoding="async">
    <img class="idle" src="${o.idleSrc}" width="${o.width}" height="${o.height}" alt="${o.alt}" decoding="async">
  </div>
</div>
<script>
(function () {
  var el = document.getElementById("cuddle"), say = document.getElementById("cuddle-say");
  var lines = ${lines}, line = 0, ASPECT = ${(o.width / o.height).toFixed(4)}, STRIDE = ${o.strideSpeed};
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var x = 16, target = x, mode = "idle", until = 0, last = 0;
  function h() { return el.getBoundingClientRect().height || 150; }
  function vw() { return document.documentElement.clientWidth; }
  function maxX() { return Math.max(16, vw() - h() * ASPECT - 16); }
  function place() { el.style.transform = "translateX(" + x.toFixed(1) + "px)"; }
  function talk() {
    say.textContent = lines[line++ % lines.length];
    // Keep the bubble on screen: shift it if it would cross either edge.
    var w = say.offsetWidth, c = x + h() * ASPECT / 2;
    var shift = Math.max(8 - (c - w / 2), 0) - Math.max(c + w / 2 - (vw() - 8), 0);
    say.style.marginLeft = shift + "px";
    say.classList.add("on");
  }
  function idle(now, ms) { mode = "idle"; el.dataset.mode = "idle"; until = now + ms; talk(); }
  function walk() {
    say.classList.remove("on");
    var m = maxX(), tries = 0;
    do { target = 16 + Math.random() * (m - 16); } while (Math.abs(target - x) < m * 0.25 && ++tries < 10);
    el.dataset.dir = target > x ? "right" : "left";
    mode = "walk"; el.dataset.mode = "walk";
  }
  if (reduce) { x = maxX(); place(); talk(); return; }
  function tick(now) {
    var dt = last ? Math.min(now - last, 100) / 1000 : 0; last = now;
    if (mode === "idle") { if (now >= until) walk(); }
    else {
      var step = STRIDE * h() * dt, dist = target - x;
      if (Math.abs(dist) <= step) { x = target; place(); idle(now, 3500 + Math.random() * 2500); }
      else { x += dist > 0 ? step : -step; place(); }
    }
    requestAnimationFrame(tick);
  }
  addEventListener("resize", function () { x = Math.min(x, maxX()); target = Math.min(target, maxX()); place(); });
  place();
  idle(performance.now(), 3000);
  requestAnimationFrame(tick);
})();
</script>`;
}
