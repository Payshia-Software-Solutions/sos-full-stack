import { COLUMN, type Snow } from "@/lib/snow";

export type Flake = { x: number; y: number; size: number; speed: number; sway: number; pace: number; phase: number; alpha: number };
export type SnowColors = { snow: string; shade: string };

/** Near flakes are bigger, faster and clearer than far ones, which gives the snow depth. */
export const newFlake = (width: number, y: number): Flake => {
  // Most flakes are far away
  const near = Math.random() ** 1.7;
  return {
    x: Math.random() * (width + 80) - 40, y,
    size: 1 + near * 2.4, speed: 20 + near * 42, alpha: 0.4 + near * 0.5,
    sway: 6 + Math.random() * 12, pace: 0.4 + Math.random() * 0.6, phase: Math.random() * 7,
  };
};

/** Moves a flake. The wind turns slowly and is the same for all of them; each one also swings on its own. */
export const moveFlake = (flake: Flake, now: number, seconds: number) => {
  const time = now / 1000;
  const wind = Math.sin(time / 9) * 9 + Math.sin(time / 3.7) * 4;
  flake.y += flake.speed * (1 + Math.sin(time * flake.pace + flake.phase * 2) * 0.12) * seconds;
  flake.x += (wind * (flake.speed / 40) + Math.cos(time * flake.pace + flake.phase) * flake.sway) * seconds;
};

/** A soft dot. Drawing this picture is faster than a new gradient for every flake. */
export const flakePicture = (color: string): HTMLCanvasElement => {
  const picture = document.createElement("canvas");
  picture.width = picture.height = 32;
  const ctx = picture.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.filter = "blur(3px)";
  ctx.beginPath();
  ctx.arc(16, 16, 10, 0, Math.PI * 2);
  ctx.fill();
  return picture;
};

export const drawFlake = (ctx: CanvasRenderingContext2D, picture: HTMLCanvasElement, { x, y, size, alpha }: Flake) => {
  ctx.globalAlpha = alpha;
  // The dot fills 20 of the 32 pixels
  const box = size * 3.2;
  ctx.drawImage(picture, x - box / 2, y - box / 2, box, box);
};

/** Time per frame without the small jumps between frames, which the eye sees as shaking. */
export const evenTime = (previous: number, measured: number) => previous + (Math.min(0.05, measured) - previous) * 0.15;

/** Lying snow as one soft curve, with its lowest line at `top`. */
export const drawDrift = (ctx: CanvasRenderingContext2D, { depth, limit }: Snow, left: number, top: number, width: number, { snow, shade }: SnowColors) => {
  const last = depth.length - 1;
  const xAt = (index: number) => left + (index === last ? width : index * COLUMN);
  const yAt = (index: number) => top - Math.min(depth[index], limit[index]);
  const surface = new Path2D();
  surface.moveTo(left, yAt(0));
  // Through the middle between two columns, with the columns as control points: no corners
  for (let index = 1; index < last; index++) {
    surface.quadraticCurveTo(xAt(index), yAt(index), (xAt(index) + xAt(index + 1)) / 2, (yAt(index) + yAt(index + 1)) / 2);
  }
  surface.lineTo(left + width, yAt(last));

  const body = new Path2D(surface);
  body.lineTo(left + width, top + 1);
  body.lineTo(left, top + 1);
  body.closePath();
  const color = ctx.createLinearGradient(0, top - Math.max(8, ...limit), 0, top + 1);
  color.addColorStop(0, snow);
  color.addColorStop(0.55, snow);
  color.addColorStop(1, shade);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fill(body);
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = shade;
  ctx.lineWidth = 1;
  ctx.stroke(surface);
  ctx.globalAlpha = 1;
};

/** The class snow-canvas in globals.css has the colours. They follow the theme. */
export const readColors = (canvas: HTMLCanvasElement): SnowColors => {
  const style = getComputedStyle(canvas);
  return { snow: style.getPropertyValue("--snow").trim() || "#e6eff6", shade: style.getPropertyValue("--snow-shade").trim() || "#a9bfd0" };
};
