// Cuddle roaming along the bottom of a page: pure CSS keyframes generated
// from a list of waypoints, looping forever. No JS, so it works under the CSP
// and inside the Edge middleware's static maintenance page.
//
// Edit ROUTE to change where Cuddle walks, how long it stops, and what it says.

const LOOP_S = 40;

/** A stop on the route: where (0 = left edge, 1 = right edge), how long to
 *  stay, and an optional speech bubble shown while stopped. Walking time to
 *  the next stop is `walk` seconds. */
type Stop = { x: number; stay: number; walk: number; say?: string; align?: "left" | "center" | "right" };

const ROUTE: Stop[] = [
  { x: 0,    stay: 3,   walk: 8,   say: "Hi, I'm Cuddle! 👋",            align: "left" },
  { x: 0.5,  stay: 4,   walk: 7,   say: "Rebuilding the labs 🔧",          align: "center" },
  { x: 1,    stay: 4,   walk: 9,   say: "I'll guide you when we're back!", align: "right" },
  { x: 0.15, stay: 3.5, walk: 1.5, say: "Your progress is safe 💾",        align: "left" },
];
// Durations above add up to LOOP_S (40s); the route ends where it started.

const HOP_PCT = 0.6; // one waddle step ≈ 0.24s
const pct = (s: number) => +((s / LOOP_S) * 100).toFixed(3);
const xAt = (f: number) => `translateX(calc((100vw - var(--cw) - 40px) * ${f}))`;

function build() {
  const move: string[] = [];
  const face: string[] = [];
  const hop: string[] = [];
  const bubbles: { text: string; align: string; frames: string[] }[] = [];

  let t = 0;
  let facing = 1;
  ROUTE.forEach((stop, i) => {
    const next = ROUTE[(i + 1) % ROUTE.length];
    const stopStart = pct(t);
    const stopEnd = pct(t + stop.stay);
    const walkEnd = pct(t + stop.stay + stop.walk);

    // Position: hold during the stop, glide to the next stop.
    move.push(`${stopStart}%{transform:${xAt(stop.x)}}`, `${stopEnd}%{transform:${xAt(stop.x)}}`);

    // Facing: turn (snap) at the moment walking starts.
    const dir = next.x > stop.x ? 1 : next.x < stop.x ? -1 : facing;
    face.push(`${stopStart}%{transform:scaleX(${facing})}`);
    if (dir !== facing) {
      face.push(`${+(stopEnd - 0.01).toFixed(3)}%{transform:scaleX(${facing})}`, `${stopEnd}%{transform:scaleX(${dir})}`);
      facing = dir;
    }

    // Waddle while walking, still while stopped.
    hop.push(`${stopStart}%,${stopEnd}%{transform:translateY(0) rotate(0)}`);
    let up = true;
    for (let p = stopEnd + HOP_PCT; p < walkEnd - HOP_PCT / 2; p += HOP_PCT) {
      hop.push(`${p.toFixed(3)}%{transform:${up ? "translateY(-6px) rotate(3deg)" : "translateY(0) rotate(-3deg)"}}`);
      up = !up;
    }
    hop.push(`${walkEnd}%{transform:translateY(0) rotate(0)}`);

    // Speech bubble: fade in just after stopping, out just before walking.
    if (stop.say) {
      const fin = Math.min(stopStart + 0.8, stopEnd);
      const fout = Math.max(stopEnd - 0.8, fin);
      bubbles.push({
        text: stop.say,
        align: stop.align ?? "center",
        frames: [
          `0%,${stopStart}%{opacity:0;transform:translateY(6px)}`,
          `${fin}%,${fout}%{opacity:1;transform:translateY(0)}`,
          `${stopEnd}%,100%{opacity:0;transform:translateY(6px)}`,
        ],
      });
    }
    t += stop.stay + stop.walk;
  });
  move.push(`100%{transform:${xAt(ROUTE[0].x)}}`);
  face.push(`100%{transform:scaleX(${facing})}`);
  return { move, face, hop, bubbles };
}

const { move, face, hop, bubbles } = build();

export const ROAM_CSS = `
html{overflow-x:clip}
body{overflow-x:clip;position:relative;padding-bottom:250px}
.roam{--cw:130px;position:absolute;left:20px;bottom:18px;width:var(--cw);pointer-events:none;
      animation:roam-move ${LOOP_S}s linear infinite}
.roam .hop{animation:roam-hop ${LOOP_S}s linear infinite;transform-origin:50% 100%}
.roam img{display:block;width:100%;height:auto;animation:roam-face ${LOOP_S}s step-end infinite}
.roam .say{position:absolute;bottom:calc(100% + 6px);white-space:nowrap;opacity:0;
      background:#161b22;border:1px solid #2d333b;border-radius:12px;padding:8px 12px;
      font-size:13px;color:#e8e8e8}
.roam .say.left{left:0}.roam .say.center{left:50%;margin-left:-90px}.roam .say.right{right:0}
@keyframes roam-move{${move.join("")}}
@keyframes roam-face{${face.join("")}}
@keyframes roam-hop{${hop.join("")}}
${bubbles.map((b, i) => `.roam .say-${i}{animation:roam-say-${i} ${LOOP_S}s linear infinite}@keyframes roam-say-${i}{${b.frames.join("")}}`).join("\n")}
@media (max-width:480px){.roam{--cw:100px}.roam .say{font-size:12px}body{padding-bottom:210px}}
@media (prefers-reduced-motion:reduce){
  .roam,.roam .hop,.roam img,.roam .say{animation:none}
  .roam{left:auto;right:20px}.roam .say-0{opacity:1;left:auto;right:0}
}
`;

export function roamHtml(imgSrc: string, alt: string): string {
  return `<div class="roam">
  ${bubbles.map((b, i) => `<div class="say say-${i} ${b.align}">${b.text}</div>`).join("\n  ")}
  <div class="hop"><img src="${imgSrc}" width="301" height="440" alt="${alt}"></div>
</div>`;
}
