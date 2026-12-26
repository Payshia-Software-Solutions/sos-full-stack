/** The snow that lies on something: a depth and the highest depth in pixels, for every COLUMN pixels of its width. */
export type Snow = { depth: number[]; limit: number[] };

export const COLUMN = 4;
export const MAX_BALL = 28;

const column = ({ depth }: Snow, x: number) => Math.min(depth.length - 1, Math.max(0, Math.round(x / COLUMN)));

export const depthAt = (snow: Snow, x: number) => snow.depth[column(snow, x)] ?? 0;

/** With roundEnds the snow gets thinner near both ends. */
export function newSnow(width: number, start: number, max: number, roundEnds: boolean): Snow {
  const last = Math.max(1, Math.floor(width / COLUMN));
  const limit = Array.from({ length: last + 1 }, (_, index) => (roundEnds ? max * Math.min(1, Math.sqrt((Math.min(index, last - index) * COLUMN) / 28)) : max));
  return { limit, depth: limit.map((most, index) => Math.max(0, Math.min(most, start + (start > 0 ? Math.sin(index / 9) * 1.5 + Math.sin(index / 23) * 2 : 0)))) };
}

/** Puts the snow of a narrower or wider place on this one. */
export function copySnow(from: Snow, to: Snow) {
  to.depth = to.limit.map((most, index) => Math.min(most, from.depth[Math.round((index / (to.limit.length - 1)) * (from.depth.length - 1))]));
}

export function addSnow({ depth, limit }: Snow, x: number, area: number) {
  const middle = Math.round(x / COLUMN);
  for (let index = Math.max(0, middle - 4); index <= Math.min(depth.length - 1, middle + 4); index++) {
    // 25 parts: 1 2 3 4 5 4 3 2 1
    depth[index] = Math.min(limit[index], depth[index] + (area * (5 - Math.abs(index - middle))) / (25 * COLUMN));
  }
}

/** Takes the snow within `reach` of x, and returns how much it was. */
export function takeSnow({ depth }: Snow, x: number, reach: number, share = 1): number {
  let area = 0;
  for (let index = Math.max(0, Math.ceil((x - reach) / COLUMN)); index <= Math.min(depth.length - 1, Math.floor((x + reach) / COLUMN)); index++) {
    const part = depth[index] * share;
    depth[index] -= part;
    area += part * COLUMN;
  }
  return area;
}

/** Steep sides slide down a little. */
export function settleSnow({ depth }: Snow) {
  for (let index = 1; index < depth.length; index++) {
    const extra = Math.abs(depth[index] - depth[index - 1]) - 1.5;
    if (extra <= 0) continue;
    const move = Math.sign(depth[index - 1] - depth[index]) * extra * 0.15;
    depth[index - 1] -= move;
    depth[index] += move;
  }
}

/** The size of a ball after it picked up more snow. Snow in a ball counts double, so that a ball grows after a short roll. */
export const growBall = (radius: number, area: number) => Math.min(MAX_BALL, Math.sqrt(radius * radius + (area * 2) / Math.PI));

/** The ball on top is smaller than the one below it. */
export const fitOnTop = (below: number, radius: number) => Math.max(8, Math.min(radius, below * 0.8));

type Lying = { x: number; balls: number[] };

/** A ball at x rolls in a direction (1 or -1) and pushes what is in its way, which pushes the next one. */
export function pushStacks<T extends Lying>(stacks: T[], x: number, radius: number, direction: number, except?: T) {
  for (const stack of stacks) {
    if (stack === except || (stack.x - x) * direction < 0) continue;
    const space = radius + stack.balls[0];
    if (Math.abs(stack.x - x) >= space) continue;
    stack.x = x + direction * space;
    pushStacks(stacks, stack.x, stack.balls[0], direction, stack);
  }
}
