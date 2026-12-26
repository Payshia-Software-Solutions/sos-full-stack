"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { SantaFlight } from "@/components/snow/SantaFlight";
import { useSnow } from "@/hooks/use-snow";
import { addSnow, copySnow, depthAt, newSnow, settleSnow, type Snow } from "@/lib/snow";
import { drawDrift, drawFlake, evenTime, flakePicture, moveFlake, newFlake, readColors, type Flake } from "@/lib/snow-draw";

/** Here SnowScene draws its own snow, to play with. */
const OWN_SNOW = "/admin/ai-assistant";
const MAX_DEPTH = 14;

/** Lets it snow over the whole window, and returns how to stop. The snow lies on the menu at the bottom of a phone, or on the lower edge. */
function startSnowfall(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const flakes: Flake[] = [];
  let size = { width: 0, height: 0 };
  let ground = 0;
  let drift: Snow = newSnow(0, 0, MAX_DEPTH, false);
  let colors = readColors(canvas);
  let picture = flakePicture(colors.shade);
  let last = performance.now();
  let seconds = 1 / 60;
  let frames = 0;
  let frame = 0;

  const measure = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width !== size.width || height !== size.height) {
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      if (width !== size.width) {
        const next = newSnow(width, 1.5, MAX_DEPTH, false);
        if (size.width) copySnow(drift, next);
        drift = next;
        const count = Math.min(110, Math.max(35, Math.round((width * height) / 14000)));
        flakes.length = 0;
        for (let i = 0; i < count; i++) flakes.push(newFlake(width, Math.random() * height));
      }
      size = { width, height };
    }
    ground = document.querySelector("[data-bottom-dock]")?.getBoundingClientRect().top ?? height;
    const now = readColors(canvas);
    if (now.shade !== colors.shade) picture = flakePicture(now.shade);
    colors = now;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (frames++ % 20 === 0) measure();
    seconds = evenTime(seconds, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, size.width, size.height);
    for (const flake of flakes) {
      moveFlake(flake, now, seconds);
      if (flake.y >= ground - depthAt(drift, flake.x)) {
        addSnow(drift, flake.x, 10 * flake.size);
        Object.assign(flake, newFlake(size.width, -6));
      }
      drawFlake(ctx, picture, flake);
    }
    settleSnow(drift);
    drawDrift(ctx, drift, 0, ground, size.width, colors);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/** The snow of the season on every page of a side, and Santa. It never takes a click. */
export function SnowOverlay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { on } = useSnow();
  const show = usePathname() !== OWN_SNOW && on;

  useEffect(() => {
    if (show && canvas.current) return startSnowfall(canvas.current);
  }, [show]);

  if (!on) return null;
  return (
    <>
      {show && <canvas ref={canvas} aria-hidden className="snow-canvas pointer-events-none fixed inset-0 z-30 h-full w-full animate-in fade-in duration-1000 print:hidden" />}
      <SantaFlight />
    </>
  );
}
