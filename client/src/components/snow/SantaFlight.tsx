"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startFireworks } from "@/lib/fireworks";
import { findSantaStop } from "@/lib/santa-stop";

const FIRST_AFTER = 5_000;
const NEXT_AFTER = 120_000;
const PARTY_MS = 5_800;
const SMALL = 0.64;

/** One leg pair swings forward while the other swings back. */
const LEGS = [
  { x: 11, back: false }, { x: 15, back: true },
  { x: 35, back: true }, { x: 39, back: false },
];

function Reindeer({ x, y, leads }: { x: number; y: number; leads?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {LEGS.map((leg) => (
        <path key={leg.x} className="santa-leg" style={{ animationDelay: leg.back ? "-0.3s" : undefined }}
          d={`M${leg.x} 30 l1 10 l-3 10`} fill="none" stroke={leg.back ? "#6f452b" : "#8a5a3b"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <path d="M5 22 q-6 -5 -5 -9 q6 1 8 7z" fill="#e9d8c4" />
      <path d="M4 25 q1 -9 12 -8 l14 1 q7 -1 10 -9 l3 -8 l9 3 l-4 14 q-2 14 -12 16 l-22 0 q-9 0 -10 -9z" fill="#9b6a45" />
      <path d="M12 33 q12 4 24 0 q-4 3 -12 3 t-12 -3z" fill="#e9d8c4" />
      {/* Antlers */}
      <path d="M46 0 q-7 -4 -7 -13 M41 -5 q-6 0 -8 -5 M49 0 q-1 -6 4 -13 M50 -6 q5 0 7 -4" fill="none" stroke="#b98d5f" strokeWidth="2" strokeLinecap="round" />
      <path d="M42 1 l-7 -1 q3 5 7 4z" fill="#8a5a3b" />
      <path d="M41 2 q2 -5 9 -3 l11 5 q4 3 1 6 q-3 2 -9 1 l-9 -1z" fill="#9b6a45" />
      <circle className="santa-plain" cx="51" cy="3.5" r="1.3" fill="#1f2937" />
      <g className="santa-happy" fill="none" stroke="#1f2937" strokeWidth="1.5" strokeLinecap="round">
        <path d="M48.8 4.4 q2.2 -3 4.4 0" />
        <path d="M52 9 q4 4 8.5 1.2" />
      </g>
      {leads && <circle className="santa-nose" cx="63" cy="6" r="6" fill="#ef4444" />}
      <circle cx="63" cy="6" r={leads ? 3 : 2} fill={leads ? "#ef4444" : "#1f2937"} />
      <path d="M38 14 l11 5" stroke="var(--sleigh)" strokeWidth="3" strokeLinecap="round" />
      <path d="M27 18 l0 17" stroke="var(--sleigh)" strokeWidth="2.5" />
    </g>
  );
}

function Santa() {
  return (
    <svg viewBox="-34 0 350 112" className="santa-bob block w-56 md:w-[22rem]">
      {[[-4, 84, 2.2], [-14, 70, 1.6], [-20, 92, 1.8], [-28, 80, 1.3], [-9, 100, 1.4]].map(([x, y, size], index) => (
        <circle key={x} className="santa-spark" style={{ animationDelay: `${index * -0.27}s` }} cx={x} cy={y} r={size} fill="#fbbf24" />
      ))}
      {/* Reins, behind the reindeer */}
      <path d="M77 57 Q120 66 173 51 Q218 48 263 39" fill="none" stroke="var(--sleigh)" strokeWidth="1.4" />
      {/* Sack */}
      <path d="M12 64 q-9 -27 9 -35 l-3 -7 l11 0 l-2 7 q18 8 11 36z" fill="var(--sack)" />
      <path d="M17 29 l12 0" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
      {/* Santa. He shakes when he laughs. */}
      <g className="santa-laugh">
      <path d="M41 70 q-3 -28 13 -29 q17 1 16 29z" fill="#dc2626" />
      <path d="M41 63 l29 0" stroke="#1f2937" strokeWidth="4" />
      <rect x="53" y="60" width="6" height="6" rx="1" fill="#fbbf24" />
      <path d="M62 48 q6 7 13 8" fill="none" stroke="#b91c1c" strokeWidth="6" strokeLinecap="round" />
      <circle cx="77" cy="57" r="3.4" fill="var(--sleigh)" />
      <g className="santa-wave">
        <path d="M47 49 q-8 -6 -9 -15" fill="none" stroke="#b91c1c" strokeWidth="6" strokeLinecap="round" />
        <circle cx="38" cy="31" r="3.6" fill="var(--sleigh)" />
      </g>
      <circle cx="57" cy="32" r="9" fill="#f5c9a6" />
      <path d="M48 32 q-2 15 10 17 q12 -2 9 -16 q-4 4 -9 3 q-7 1 -10 -4z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
      <circle className="santa-plain" cx="61" cy="30" r="1.2" fill="#1f2937" />
      <g className="santa-happy">
        <path d="M58.6 30.8 q2.4 -3.2 4.8 0" fill="none" stroke="#1f2937" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M55.5 37 q5 1.6 9.5 -0.6 q-0.6 6.6 -5 6.6 q-4 -0.4 -4.5 -6z" fill="#7f1d1d" />
        <path d="M57.4 41 q2.6 -1.6 5 0 q-1 2 -2.6 2 q-1.6 0 -2.4 -2z" fill="#f87171" />
      </g>
      <circle cx="66" cy="33" r="2" fill="#ef9a86" />
      <path d="M47 26 l-8 -6 q6 -12 18 -10 q9 3 10 16z" fill="#dc2626" />
      <rect x="46" y="23" width="22" height="5" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
      <circle cx="39" cy="20" r="3.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
      </g>
      <g className="santa-happy santa-says">
        <path d="M84 2 h60 q8 0 8 8 v8 q0 8 -8 8 h-50 l-13 9 l3 -10 q-7 -1 -7 -8 v-7 q0 -8 7 -8z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <text x="114.5" y="18.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#b91c1c">Ho ho ho!</text>
      </g>
      {/* Sleigh */}
      <path d="M2 52 q8 2 10 10 l58 0 q12 0 13 -14 q9 2 7 12 q-3 27 -24 27 l-42 0 q-20 0 -22 -35z" fill="var(--sleigh)" />
      <path d="M2 52 q8 2 10 10 l58 0 q12 0 13 -14" fill="none" stroke="#e0b252" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 87 l-3 11 M62 87 l3 11 M6 98 l74 0 q14 0 14 -11" fill="none" stroke="#e0b252" strokeWidth="3" strokeLinecap="round" />
      <Reindeer x={130} y={34} />
      <Reindeer x={220} y={22} leads />
    </svg>
  );
}

/**
 * Santa and his reindeer fly over the page (also over the identity banner, but under menus and dialogs), soon after it
 * opens and then every two minutes. When there is free space beside the title of the page, they stop there, let off
 * fireworks, laugh and fly on. They never take a click.
 */
export function SantaFlight() {
  const [flights, setFlights] = useState(0);
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    if (flying) return;
    const timer = setTimeout(() => setFlying(true), flights ? NEXT_AFTER : FIRST_AFTER);
    return () => clearTimeout(timer);
  }, [flying, flights]);

  const land = useCallback(() => {
    setFlights((count) => count + 1);
    setFlying(false);
  }, []);
  return flying ? <Flight onEnd={land} /> : null;
}

function Flight({ onEnd }: { onEnd: () => void }) {
  const sleigh = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [party, setParty] = useState(false);

  useEffect(() => {
    const item = sleigh.current!;
    let { offsetWidth: width, offsetHeight: height } = item;
    const right = window.innerWidth;
    let stop = findSantaStop(width, height);
    if (!stop && (stop = findSantaStop(SMALL * width, SMALL * height))) {
      // Beside the buttons of a page there is often room for a smaller one
      (item.firstElementChild as SVGElement).style.width = `${SMALL * width}px`;
      width *= SMALL;
      height *= SMALL;
    }
    let moving: Animation | undefined;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let stopFireworks: (() => void) | undefined;
    const move = (from: number, to: number, duration: number, easing: string, then: () => void) => {
      moving = item.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration, easing, fill: "both" });
      moving.onfinish = then;
    };

    if (!stop) {
      move(-width, right, 14_000, "linear", onEnd);
    } else {
      const { x, y } = stop;
      item.style.top = `${y}px`;
      const leave = () => {
        setParty(false);
        move(x, right, 2_600, "cubic-bezier(0.6, 0, 0.9, 0.6)", onEnd);
      };
      move(-width, x, 5_500, "cubic-bezier(0.2, 0.6, 0.35, 1)", () => {
        // Another page was opened on the way, or this one was scrolled
        const now = findSantaStop(width, height);
        if (!now || Math.abs(now.x - x) > 40 || Math.abs(now.y - y) > 20) return leave();
        setParty(true);
        const at = (part: number, up: number, after: number) => ({ x: x + width * part, from: y + height * 0.55, to: Math.max(28, y + height * up), after });
        stopFireworks = startFireworks(canvas.current!, [
          at(-0.18, 0.1, 0.2), at(0.5, -0.1, 0.9), at(-0.4, 0.35, 1.5), at(0.95, 0.1, 2.1), at(-0.1, 0, 2.8), at(0.42, 0.05, 3.4), at(-0.32, 0.15, 3.9),
        ], ["#2dbfae", "#f2b134", "#ef4444", "#8b7cf6"]);
        waiting = setTimeout(leave, PARTY_MS);
      });
    }
    return () => {
      if (moving) moving.onfinish = null;
      moving?.cancel();
      clearTimeout(waiting);
      stopFireworks?.();
    };
  }, [onEnd]);

  return (
    <div aria-hidden data-santa data-party={party} className="pointer-events-none fixed inset-0 z-[45] overflow-hidden print:hidden">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div ref={sleigh} className="santa-flight absolute left-0 top-[16%] w-max"><Santa /></div>
    </div>
  );
}
