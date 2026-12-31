"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const STORAGE_KEY = "kubeforge:theme";
const SPREAD_MS = 1100;
const FADE_MS = 260;
const TENDRILS = 11;
const BEADS = 7; // circles per tendril; the goo filter melts them into one strand

type Theme = "day" | "night";

function applyTheme(theme: Theme) {
  if (theme === "night") document.documentElement.dataset.theme = "night";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {}
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Per tendril: direction, how far ahead of the body it reaches, and how thick it is. */
function makeTendrils() {
  return Array.from({ length: TENDRILS }, (_, i) => ({
    angle: (i / TENDRILS) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
    reach: 0.35 + Math.random() * 0.35,
    width: 16 + Math.random() * 18,
    wobble: Math.random() * Math.PI * 2,
  }));
}

/**
 * One-click dark mode. Turning it on, black liquid bursts out of the switch: tendrils
 * shoot ahead, the body swells behind them and swallows the page, then the page is
 * dark underneath. Turning it off, the liquid pulls back into the switch.
 * With Reduce Motion on, the theme simply changes.
 */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme | null>(null);
  const [goo, setGoo] = useState<{ x: number; y: number; dir: "in" | "out" } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const layer = useRef<SVGSVGElement>(null);
  const body = useRef<SVGCircleElement>(null);
  const beads = useRef<(SVGCircleElement | null)[]>([]);
  const busy = useRef(false);

  // The pre-paint script in the layout has already set the attribute; read it back.
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "night" ? "night" : "day");
  }, []);

  useEffect(() => {
    if (!goo) return;
    const { x, y, dir } = goo;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));
    const tendrils = makeTendrils();
    let raf = 0;
    let start = 0;

    const draw = (p: number) => {
      // The body lags behind the tendrils, then rushes to cover everything.
      const e = easeInOut(p);
      body.current?.setAttribute("r", String(Math.max(0, e * far * 1.25)));
      tendrils.forEach((t, i) => {
        const tip = Math.min(1, p * (1.6 + t.reach)) * far * (0.55 + t.reach);
        for (let b = 0; b < BEADS; b++) {
          const el = beads.current[i * BEADS + b];
          if (!el) continue;
          const k = (b + 1) / BEADS;
          const d = tip * k;
          const sway = Math.sin(t.wobble + k * 3 + p * 6) * 0.12 * k;
          const a = t.angle + sway;
          el.setAttribute("cx", String(x + Math.cos(a) * d));
          el.setAttribute("cy", String(y + Math.sin(a) * d));
          el.setAttribute("r", String(p === 0 ? 0 : t.width * (1.1 - k * 0.6)));
        }
      });
    };

    const finish = () => {
      if (dir === "in") {
        applyTheme("night");
        setTheme("night");
        // The page is dark underneath now: let the liquid dissolve into it.
        layer.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: "forwards" }).finished.then(
          () => {
            busy.current = false;
            setGoo(null);
          }
        );
      } else {
        busy.current = false;
        setGoo(null);
      }
    };

    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / SPREAD_MS);
      draw(dir === "in" ? t : 1 - t);
      if (t < 1) raf = requestAnimationFrame(step);
      else finish();
    };

    if (dir === "out") {
      // Cover the page first, switch to light under the liquid, then pull it back.
      draw(1);
      applyTheme("day");
      setTheme("day");
    } else {
      draw(0);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [goo]);

  function toggle() {
    if (busy.current || theme === null) return;
    const next: Theme = theme === "night" ? "day" : "night";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      applyTheme(next);
      setTheme(next);
      return;
    }
    const r = button.current!.getBoundingClientRect();
    busy.current = true;
    setGoo({ x: r.left + r.width / 2, y: r.top + r.height / 2, dir: next === "night" ? "in" : "out" });
  }

  const night = theme === "night";

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-pressed={night}
        aria-label="Dark mode"
        title={night ? "Turn dark mode off" : "Turn dark mode on"}
        className="relative z-[101] inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/40 text-white transition-colors hover:bg-white/10"
      >
        {night ? (
          <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="4" />
            <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        ) : (
          <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        )}
      </button>

      {goo &&
        createPortal(
          <svg ref={layer} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[100] h-full w-full">
            <defs>
              {/* Blur, then sharpen the alpha: nearby circles fuse like liquid. A little
                  turbulence makes the edge ripple instead of staying perfectly round. */}
              <filter id="venom-goo" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="12" result="blur" />
                <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
                <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="7" result="noise" />
                <feDisplacementMap in="goo" in2="noise" scale="36" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <radialGradient id="venom-sheen" cx="35%" cy="30%" r="80%">
                <stop offset="0%" stopColor="#1d2030" />
                <stop offset="55%" stopColor="#07080c" />
                <stop offset="100%" stopColor="#020203" />
              </radialGradient>
            </defs>
            <g filter="url(#venom-goo)" fill="url(#venom-sheen)">
              <circle ref={body} cx={goo.x} cy={goo.y} r={0} />
              {Array.from({ length: TENDRILS * BEADS }, (_, i) => (
                <circle
                  key={i}
                  ref={(el) => {
                    beads.current[i] = el;
                  }}
                  cx={goo.x}
                  cy={goo.y}
                  r={0}
                />
              ))}
            </g>
          </svg>,
          document.body
        )}
    </>
  );
}
