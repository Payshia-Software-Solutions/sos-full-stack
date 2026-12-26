"use client";

import { useEffect, useRef, useState } from "react";
import { Brush } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSnow } from "@/hooks/use-snow";
import { addSnow, COLUMN, copySnow, depthAt, fitOnTop, growBall, newSnow, pushStacks, settleSnow, takeSnow, type Snow } from "@/lib/snow";
import { drawDrift, drawFlake, evenTime, flakePicture, moveFlake, newFlake, readColors, type Flake } from "@/lib/snow-draw";

const BUILT_KEY = "ai-snowman-built";
const FIRST_BALL = 7;
const MAN = 3;
/** This much snow that does not fit any more makes one end of the question box slide. */
const SLIDE_AT = 350;

/** One to three balls on each other, the lowest first. Three are a snowman. `x` counts from the left end of the place. */
type Stack = { x: number; balls: number[]; turn: number; hop: number };
/** Where snow lies: on the question box, and on the floor of the page. */
type Place = { snow: Snow; width: number; stacks: Stack[]; left: number; top: number; max: number; isBox: boolean };
/** From here on, `x` counts from the left of the page and `y` is the lowest point. */
type Held = Stack & { y: number; startX: number; startY: number; moved: boolean; fromSnow: Place | null; rollsOn: Place | null };
type Falling = Stack & { y: number; vx: number; vy: number };
/** Snow that slid off an end of the question box. It becomes part of the snow on the floor. */
type Clump = { x: number; y: number; vx: number; vy: number; size: number; area: number; wait: number };
type Puff = { x: number; y: number; vx: number; vy: number; life: number; size: number };

const newPlace = (max: number, isBox: boolean): Place => ({ snow: newSnow(0, 0, max, isBox), width: 0, stacks: [], left: 0, top: 0, max, isBox });
/** Kept outside the page, so that a snowman is still there after a chat. */
const box = newPlace(20, true);
const floor = newPlace(36, false);

/** The middle of each ball above the lowest point of the stack. */
const middles = (balls: number[]) => {
  let bottom = 0;
  return balls.map((radius) => {
    const middle = bottom + radius;
    bottom += radius * 1.65;
    return middle;
  });
};
const heightOf = (balls: number[]) => (middles(balls).at(-1) ?? 0) + (balls.at(-1) ?? 0);

function drawStack(ctx: CanvasRenderingContext2D, x: number, bottom: number, { balls, turn, hop }: Stack, snowColor: string, shade: string, time: number) {
  const isMan = balls.length === MAN;
  const at = middles(balls);
  ctx.save();
  ctx.translate(x, bottom - Math.sin(hop * Math.PI) * 14);
  ctx.rotate(isMan ? Math.sin(hop * Math.PI * 4) * 0.08 : 0);

  if (isMan) {
    ctx.strokeStyle = "#8a5a3b";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    const wave = Math.sin(hop * Math.PI * 6) * 7;
    const reach = balls[1] + 13;
    for (const side of [-1, 1]) {
      const handY = -at[1] - 9 - (side === 1 ? wave : 0);
      ctx.beginPath();
      ctx.moveTo(side * balls[1] * 0.8, -at[1]);
      ctx.lineTo(side * reach, handY);
      ctx.moveTo(side * (reach - 4), handY + 3);
      ctx.lineTo(side * (reach + 1), handY + 5);
      ctx.stroke();
    }
  }

  balls.forEach((radius, index) => {
    const y = -at[index];
    const light = ctx.createRadialGradient(-radius * 0.35, y - radius * 0.4, radius * 0.1, 0, y, radius);
    light.addColorStop(0, snowColor);
    light.addColorStop(0.65, snowColor);
    light.addColorStop(1, shade);
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (balls.length > 1) return;
    // Small marks, so that you see the ball roll
    ctx.fillStyle = shade;
    for (const mark of [0, 2.2, 4.1]) {
      ctx.beginPath();
      ctx.arc(Math.cos(turn + mark) * radius * 0.55, y + Math.sin(turn + mark) * radius * 0.55, radius * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  if (isMan) {
    const [, body, head] = balls;
    const face = -at[2];
    const dot = (dx: number, y: number, size: number) => { ctx.beginPath(); ctx.arc(dx, y, size, 0, Math.PI * 2); ctx.fill(); };
    ctx.fillStyle = "#1f2937";
    dot(0, -at[1] - body * 0.25, 1.8);
    dot(0, -at[1] + body * 0.3, 1.8);
    if (time % 4 < 0.14) {
      ctx.fillRect(-head * 0.5, face - head * 0.2, head * 0.3, 1.2);
      ctx.fillRect(head * 0.2, face - head * 0.2, head * 0.3, 1.2);
    } else {
      dot(-head * 0.35, face - head * 0.2, head * 0.12);
      dot(head * 0.35, face - head * 0.2, head * 0.12);
    }
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, face + head * 0.15, head * 0.45, 0.4, Math.PI - 0.4);
    ctx.stroke();
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(0, face - head * 0.08);
    ctx.lineTo(head * 0.75, face + head * 0.12);
    ctx.lineTo(0, face + head * 0.22);
    ctx.fill();
    // Scarf
    ctx.fillStyle = "#0d9488";
    ctx.beginPath();
    ctx.roundRect(-head * 0.8, face + head * 0.68, head * 1.6, head * 0.36, 3);
    ctx.roundRect(head * 0.25, face + head * 0.8, head * 0.36, head, 2);
    ctx.fill();
    // Hat
    ctx.fillStyle = "#374151";
    ctx.beginPath();
    ctx.roundRect(-head * 0.95, face - head * 0.86, head * 1.9, head * 0.2, 2);
    ctx.roundRect(-head * 0.6, face - head * 1.75, head * 1.2, head * 0.95, 2);
    ctx.fill();
    ctx.fillStyle = "#0d9488";
    ctx.fillRect(-head * 0.6, face - head * 1.08, head * 1.2, head * 0.22);
  }
  ctx.restore();
}

/** Runs the snow in `area`. It lies on the element with data-snow-ledge and on the floor. Returns how to sweep it away and how to stop. */
function startSnow(canvas: HTMLCanvasElement, area: HTMLElement, onSnowman: () => void) {
  const ctx = canvas.getContext("2d")!;
  const flakes: Flake[] = [];
  let puffs: Puff[] = [];
  let falling: Falling[] = [];
  let clumps: Clump[] = [];
  /** The snow that did not fit on the left and right half of the question box */
  let extra: [left: number, right: number] = [0, 0];
  let held: Held | null = null;
  /** How far the brush is, from 0 to 1 */
  let sweep: number | null = null;
  let dropClick = false;
  /** From the top down. Without a question box there is only the floor. */
  let places: Place[] = [];
  let size = { width: 0, height: 0 };
  let colors = readColors(canvas);
  let picture = flakePicture(colors.shade);
  let seconds = 1 / 60;
  let last = performance.now();
  let frames = 0;
  let frame = 0;

  const puff = (x: number, y: number, count: number) => {
    for (let i = 0; i < count && puffs.length < 250; i++) {
      puffs.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 130 - 20, life: 1, size: 1 + Math.random() * 2.2 });
    }
  };

  const setPlace = (place: Place, left: number, top: number, width: number) => {
    place.left = left;
    place.top = top;
    if (Math.abs(width - place.width) <= 1) return;
    const snow = newSnow(width, 9, place.max, place.isBox);
    if (place.width) {
      copySnow(place.snow, snow);
      for (const stack of place.stacks) stack.x *= width / place.width;
    }
    place.snow = snow;
    place.width = width;
  };
  const measure = () => {
    const page = area.getBoundingClientRect();
    const edge = area.querySelector("[data-snow-ledge]")?.getBoundingClientRect();
    if (page.width !== size.width || page.height !== size.height) {
      size = { width: page.width, height: page.height };
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(size.width * scale);
      canvas.height = Math.round(size.height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      flakes.length = 0;
      const count = Math.min(150, Math.round((size.width * size.height) / 8000));
      for (let i = 0; i < count; i++) flakes.push(newFlake(size.width, Math.random() * size.height));
    }
    const hasBox = edge && edge.width > 80;
    if (hasBox) setPlace(box, edge.left - page.left + 6, edge.top - page.top + 1, edge.width - 12);
    setPlace(floor, 0, size.height, size.width);
    places = hasBox ? [box, floor] : [floor];
  };

  /** The snow near one end of the question box breaks off and falls. */
  const slide = (side: 0 | 1) => {
    const end = side === 0 ? 0 : box.width;
    const out = side === 0 ? -1 : 1;
    // Most at the end and less further in, so that a slope is left and no step
    const area = [30, 60, 90, 120, 150].reduce((sum, reach) => sum + takeSnow(box.snow, end, reach, 0.3), extra[side]);
    extra[side] = 0;
    const count = 26;
    for (let i = 0; i < count; i++) {
      clumps.push({
        x: box.left + end - out * Math.random() * 10, y: box.top - Math.random() * 6,
        vx: out * (14 + Math.random() * 38), vy: 0, size: 1.4 + Math.random() * 2.8, area: area / count, wait: Math.random() * 0.9,
      });
    }
  };

  const isOver = (place: Place, x: number) => x >= place.left && x <= place.left + place.width;
  /** Where the lowest point of a ball is, a little deep in the snow. `x` counts from the left of the place. */
  const groundAt = (place: Place, x: number) => place.top - depthAt(place.snow, x) * 0.6;
  const inside = (place: Place, x: number, radius: number) => Math.min(place.width - radius - 4, Math.max(radius + 4, x));

  /** Where a ball or a snowman comes to rest: on another ball, on a free spot, or nowhere when the place is full. */
  const findSpot = (place: Place, x: number, balls: number[]): { on?: Stack; x: number } | null => {
    if (balls.length === 1) {
      const on = place.stacks.find((stack) => stack.balls.length < MAN && Math.abs(stack.x - x) < stack.balls[0] + 4);
      if (on) return { on, x: on.x };
    }
    const wanted = inside(place, x, balls[0]);
    const isFree = (spot: number) => spot === inside(place, spot, balls[0]) && place.stacks.every((stack) => Math.abs(stack.x - spot) >= stack.balls[0] + balls[0]);
    for (let step = 0; step < place.width; step += 4) {
      if (isFree(wanted + step)) return { x: wanted + step };
      if (isFree(wanted - step)) return { x: wanted - step };
    }
    return null;
  };

  const land = (place: Place, { balls, turn }: Stack, { on, x }: { on?: Stack; x: number }) => {
    if (!on) {
      place.stacks.push({ x, balls, turn, hop: 0 });
      return puff(place.left + x, groundAt(place, x), 8);
    }
    on.balls.push(fitOnTop(on.balls[on.balls.length - 1], balls[0]));
    on.hop = 1;
    puff(place.left + x, groundAt(place, x) - heightOf(on.balls), on.balls.length === MAN ? 40 : 8);
    if (on.balls.length === MAN) onSnowman();
  };

  /** What was pushed over the end of the question box falls. */
  const dropOver = (place: Place) => {
    if (!place.isBox) {
      for (const stack of place.stacks) stack.x = inside(place, stack.x, stack.balls[0]);
      return;
    }
    place.stacks = place.stacks.filter((stack) => {
      if (stack.x >= 0 && stack.x <= place.width) return true;
      falling.push({ ...stack, hop: 0, x: place.left + stack.x, y: place.top, vx: stack.x < 0 ? -110 : 110, vy: 0 });
      return false;
    });
  };

  const point = (event: { clientX: number; clientY: number }) => {
    const page = area.getBoundingClientRect();
    return { x: event.clientX - page.left, y: event.clientY - page.top };
  };
  type Point = { x: number; y: number };
  const stackAt = ({ x, y }: Point) => {
    for (const place of places) {
      const stack = place.stacks.find((s) => {
        const bottom = groundAt(place, s.x);
        return Math.abs(place.left + s.x - x) <= Math.max(12, s.balls[0]) && y <= bottom && y >= bottom - heightOf(s.balls) - 6;
      });
      if (stack) return { place, stack };
    }
    return null;
  };
  const snowAt = ({ x, y }: Point) => places.find((place) => {
    const depth = depthAt(place.snow, x - place.left);
    return isOver(place, x) && depth > 0.5 && y <= place.top + 2 && y >= place.top - Math.max(depth, 5) - 5;
  });
  const canTake = (event: { clientX: number; clientY: number; target: EventTarget | null }) => {
    if (sweep !== null || !(event.target instanceof Node) || !area.contains(event.target)) return false;
    const at = point(event);
    return !!stackAt(at) || !!snowAt(at);
  };
  /** A ball that is held low rolls; higher up it is in the hand. */
  const isLow = (place: Place, y: number) => y > place.top - 48 && y < place.top + 40;

  const onDown = (event: PointerEvent) => {
    dropClick = false;
    if (event.button !== 0 || held || !canTake(event)) return;
    const at = point(event);
    const found = stackAt(at);
    event.preventDefault();
    event.stopPropagation();
    dropClick = true;
    held = { x: at.x, y: at.y, startX: at.x, startY: at.y, moved: false, fromSnow: found ? null : snowAt(at)!, rollsOn: null, balls: [FIRST_BALL], turn: 0, hop: 0 };
    if (found) {
      const { place, stack } = found;
      held.x = place.left + stack.x;
      held.y = groundAt(place, stack.x);
      if (stack.balls.length === 2) {
        held.balls = [stack.balls.pop()!];
        held.y -= heightOf(stack.balls) * 0.9;
      } else {
        held.balls = stack.balls;
        held.turn = stack.turn;
        place.stacks = place.stacks.filter((other) => other !== stack);
      }
    }
    area.setPointerCapture(event.pointerId);
  };

  const onMove = (event: PointerEvent) => {
    if (!held) {
      area.style.cursor = event.pointerType === "mouse" && canTake(event) ? "grab" : "";
      return;
    }
    area.style.cursor = "grabbing";
    const at = point(event);
    if (!held.moved && Math.hypot(at.x - held.startX, at.y - held.startY) < 4) return;
    held.moved = true;
    const place = held.rollsOn && isLow(held.rollsOn, at.y) ? held.rollsOn : places.find((p) => isOver(p, at.x) && isLow(p, at.y));
    if (!place) {
      held.rollsOn = null;
      held.x = at.x;
      held.y = at.y + held.balls[0];
      return;
    }
    // Go over every column between the two points, also when the pointer moves fast. A ball that comes from above starts here.
    if (held.rollsOn !== place && !held.fromSnow) held.x = at.x;
    held.rollsOn = place;
    held.fromSnow = null;
    const to = place.isBox ? at.x : place.left + inside(place, at.x - place.left, held.balls[0]);
    const from = held.x;
    const steps = Math.ceil(Math.abs(to - from) / COLUMN);
    for (let i = 1; i <= steps; i++) {
      const x = from + ((to - from) * i) / steps - place.left;
      if (held.balls.length === 1) held.balls[0] = growBall(held.balls[0], takeSnow(place.snow, x, held.balls[0] * 0.6, 0.6));
      pushStacks(place.stacks, x, held.balls[0], Math.sign(to - from));
      held.turn += (to - from) / steps / held.balls[0];
      held.x = place.left + x;
      held.y = groundAt(place, x);
      dropOver(place);
      if (!isOver(place, held.x)) {
        // Over the end of the box
        falling.push({ x: held.x, y: held.y, balls: held.balls, turn: held.turn, hop: 0, vx: Math.sign(to - from) * 110, vy: 0 });
        held = null;
        area.style.cursor = "";
        return;
      }
    }
  };

  const onUp = (event: PointerEvent) => {
    if (area.hasPointerCapture(event.pointerId)) area.releasePointerCapture(event.pointerId);
    if (!held) return;
    const { moved, fromSnow, startX, x, y, balls, turn } = held;
    held = null;
    area.style.cursor = "";
    if (!moved && fromSnow) {
      takeSnow(fromSnow.snow, startX - fromSnow.left, 28);
      puff(startX, fromSnow.top - 6, 24);
      return;
    }
    // A snowman that is only clicked jumps and waves
    const place = moved ? null : places.find((p) => isOver(p, x) && y <= p.top + 1);
    if (!place) falling.push({ x, y, balls, turn, hop: 0, vx: 0, vy: 0 });
    else {
      const on = place.stacks.find((stack) => stack.balls.length < MAN && Math.abs(place.left + stack.x - x) < 1);
      if (on) on.balls.push(balls[0]);
      else place.stacks.push({ x: x - place.left, balls, turn, hop: 1 });
    }
  };
  // The click that follows must not reach a button below a snowman
  const onClick = (event: MouseEvent) => {
    if (!dropClick) return;
    dropClick = false;
    event.preventDefault();
    event.stopPropagation();
  };
  // Without this a finger scrolls the page and does not roll the ball
  const onTouch = (event: TouchEvent) => {
    if (held || canTake({ clientX: event.touches[0].clientX, clientY: event.touches[0].clientY, target: event.target })) event.preventDefault();
  };

  /** Moves a falling ball. Returns false when it lies somewhere. */
  const fall = (ball: Falling, seconds: number) => {
    const before = ball.y;
    ball.vy += 1500 * seconds;
    ball.y += ball.vy * seconds;
    ball.x += ball.vx * seconds;
    ball.turn += (ball.vx * seconds) / ball.balls[0];
    const place = places.find((p) => isOver(p, ball.x) && before <= p.top + 1) ?? floor;
    const spot = findSpot(place, ball.x - place.left, ball.balls);
    if (!spot) {
      puff(ball.x, ball.y, 30);
      return false;
    }
    ball.x += (place.left + spot.x - ball.x) * Math.min(1, seconds * 14);
    const rest = groundAt(place, spot.x) - (spot.on ? heightOf(spot.on.balls) * 0.9 : 0);
    if (ball.y < rest || ball.vy < 0) return true;
    if (!spot.on && ball.vy > 420) {
      puff(ball.x, rest, 14);
      ball.y = rest;
      ball.vy *= -0.28;
      ball.vx *= 0.6;
      return true;
    }
    land(place, ball, spot);
    return false;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    seconds = evenTime(seconds, (now - last) / 1000);
    last = now;
    measure();
    if (frames++ % 30 === 0) {
      const now = readColors(canvas);
      if (now.shade !== colors.shade) picture = flakePicture(now.shade);
      colors = now;
    }
    ctx.clearRect(0, 0, size.width, size.height);
    const show = (stack: Stack, x: number, bottom: number) => drawStack(ctx, x, bottom, stack, colors.snow, colors.shade, now / 1000);

    for (const flake of flakes) {
      moveFlake(flake, now, seconds);
      const place = places.find((p) => isOver(p, flake.x) && flake.y >= p.top - depthAt(p.snow, flake.x - p.left) && (!p.isBox || flake.y < p.top + 6));
      if (place && sweep === null) {
        const left = addSnow(place.snow, flake.x - place.left, 25 * flake.size);
        if (place.isBox) {
          const side = flake.x - place.left < place.width / 2 ? 0 : 1;
          extra[side] += left;
          if (extra[side] > SLIDE_AT) slide(side);
        }
      }
      if (place || flake.y > size.height) Object.assign(flake, newFlake(size.width, -6));
      drawFlake(ctx, picture, flake);
    }
    ctx.globalAlpha = 1;

    const swept = sweep;
    if (sweep !== null) sweep = sweep >= 1 ? null : Math.min(1, sweep + seconds / 0.7);
    for (const place of places) {
      const { left, top, width, snow } = place;
      settleSnow(snow);
      if (swept !== null && sweep !== null) {
        const to = sweep * width;
        const reach = (to - swept * width) / 2;
        if (takeSnow(snow, to - reach, reach + COLUMN) > 0) puff(left + to, top - 5, 5);
        place.stacks = place.stacks.filter((stack) => {
          if (stack.x > to) return true;
          puff(left + stack.x, groundAt(place, stack.x) - heightOf(stack.balls) / 2, 30);
          return false;
        });
      }
      for (const stack of place.stacks) {
        stack.hop = Math.max(0, stack.hop - seconds * 1.4);
        show(stack, left + stack.x, groundAt(place, stack.x));
      }
      // In front of the balls that lie in it
      drawDrift(ctx, snow, left, top, width, colors);
    }

    falling = falling.filter((ball) => {
      if (!fall(ball, seconds)) return false;
      show(ball, ball.x, ball.y);
      return true;
    });
    if (held && (held.moved || !held.fromSnow)) show(held, held.x, held.y);

    ctx.fillStyle = colors.snow;
    ctx.strokeStyle = colors.shade;
    ctx.lineWidth = 0.75;
    clumps = clumps.filter((clump) => {
      clump.wait -= seconds;
      if (clump.wait > 0) return true;
      clump.vy += 520 * seconds;
      clump.vx *= 1 - seconds;
      clump.x += clump.vx * seconds;
      clump.y += clump.vy * seconds;
      if (clump.y >= floor.top - depthAt(floor.snow, clump.x)) {
        addSnow(floor.snow, clump.x, clump.area);
        puff(clump.x, clump.y, 1);
        return false;
      }
      ctx.beginPath();
      ctx.arc(clump.x, clump.y, clump.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return true;
    });
    puffs = puffs.filter((part) => {
      part.life -= seconds * 1.5;
      part.vy += 380 * seconds;
      part.x += part.vx * seconds;
      part.y += part.vy * seconds;
      if (part.life <= 0) return false;
      ctx.globalAlpha = part.life;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return true;
    });
    ctx.globalAlpha = 1;
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  area.addEventListener("pointerdown", onDown, { capture: true, signal });
  area.addEventListener("pointermove", onMove, { signal });
  area.addEventListener("pointerup", onUp, { signal });
  area.addEventListener("pointercancel", onUp, { signal });
  area.addEventListener("click", onClick, { capture: true, signal });
  area.addEventListener("touchstart", onTouch, { passive: false, signal });
  frame = requestAnimationFrame(draw);

  return {
    sweepAway: () => { sweep = 0; extra = [0, 0]; },
    stop: () => {
      cancelAnimationFrame(frame);
      listeners.abort();
      area.style.cursor = "";
      // A ball in the hand or in the air is put down
      for (const ball of held && !held.fromSnow ? [...falling, held] : falling) {
        const place = places.find((p) => isOver(p, ball.x) && ball.y <= p.top + 1) ?? floor;
        const spot = findSpot(place, ball.x - place.left, ball.balls);
        if (spot) land(place, ball, spot);
      }
    },
  };
}

/** Falling snow for the empty chat. Drag the snow to roll balls; three on each other are a snowman. */
export function SnowScene() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof startSnow> | null>(null);
  const { on } = useSnow();
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    setShowHint(!localStorage.getItem(BUILT_KEY));
  }, []);

  useEffect(() => {
    const area = canvas.current?.parentElement;
    if (!on || !canvas.current || !area) return;
    const running = startSnow(canvas.current, area, () => {
      localStorage.setItem(BUILT_KEY, "1");
      setShowHint(false);
    });
    scene.current = running;
    return () => {
      scene.current = null;
      running.stop();
    };
  }, [on]);

  if (!on) return null;
  return (
    <>
      <canvas ref={canvas} aria-hidden className="snow-canvas pointer-events-none absolute inset-0 z-10 h-full w-full" />
      {showHint && <p className="pointer-events-none absolute inset-x-4 top-14 text-center text-xs text-muted-foreground md:inset-x-40 md:top-5">Drag the snow to roll a ball. Lift it onto another one: 3 make a snowman.</p>}
      <Button type="button" variant="ghost" size="icon" className="absolute right-3 top-3 z-20 h-8 w-8 text-muted-foreground" onClick={() => scene.current?.sweepAway()} aria-label="Clear the snow" title="Clear the snow"><Brush className="h-4 w-4" /></Button>
    </>
  );
}
