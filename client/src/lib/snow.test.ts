import { describe, expect, it } from "vitest";
import { addSnow, copySnow, depthAt, fitOnTop, growBall, MAX_BALL, newSnow, pushStacks, settleSnow, takeSnow } from "./snow";

const total = ({ depth }: { depth: number[] }) => depth.reduce((sum, height) => sum + height, 0);

describe("snow", () => {
  it("never gets deeper than the limit", () => {
    const snow = newSnow(400, 5, 20, true);
    for (let i = 0; i < 900; i++) addSnow(snow, 200, 60);
    expect(Math.max(...snow.depth)).toBeLessThanOrEqual(20);
    expect(depthAt(snow, 200)).toBeCloseTo(snow.limit[50]);
    expect(depthAt(snow, 200)).toBeGreaterThan(9);
    expect(snow.depth[0]).toBe(0);
    expect(newSnow(400, 8, 30, false).depth[0]).toBeGreaterThan(5);
  });

  it("tells how much snow did not fit", () => {
    const snow = newSnow(400, 0, 20, true);
    expect(addSnow(snow, 200, 60)).toBe(0);
    for (let i = 0; i < 900; i++) addSnow(snow, 200, 60);
    expect(addSnow(snow, 200, 60)).toBeCloseTo(60);
  });

  it("has hills when it is full, and no steps", () => {
    const { limit } = newSnow(800, 0, 20, false);
    expect(Math.max(...limit) - Math.min(...limit)).toBeGreaterThan(4);
    limit.slice(1).forEach((most, index) => expect(Math.abs(most - limit[index])).toBeLessThan(1));
  });

  it("is gone where it was taken, and stays elsewhere", () => {
    const snow = newSnow(400, 10, 20, true);
    const before = depthAt(snow, 300);
    expect(takeSnow(snow, 100, 20)).toBeGreaterThan(0);
    expect(depthAt(snow, 100)).toBe(0);
    expect(depthAt(snow, 300)).toBe(before);
    expect(takeSnow(snow, 100, 20)).toBe(0);
  });

  it("does not lose snow when it slides", () => {
    const snow = newSnow(400, 10, 20, true);
    takeSnow(snow, 200, 30);
    const before = total(snow);
    for (let i = 0; i < 200; i++) settleSnow(snow);
    expect(total(snow)).toBeCloseTo(before);
    expect(Math.min(...snow.depth)).toBeGreaterThanOrEqual(0);
  });

  it("moves to a place of another width", () => {
    const next = newSnow(200, 0, 20, true);
    copySnow(newSnow(400, 10, 20, true), next);
    expect(next.depth).toHaveLength(51);
    expect(depthAt(next, 100)).toBeGreaterThan(5);
  });

  it("makes balls that grow up to a limit and fit on each other", () => {
    expect(growBall(7, 100)).toBeGreaterThan(7);
    expect(growBall(7, 1e6)).toBe(MAX_BALL);
    expect(fitOnTop(20, 28)).toBe(16);
    expect(fitOnTop(20, 12)).toBe(12);
  });

  it("pushes the balls in the way, and not the ones behind or far away", () => {
    const stacks = [{ x: 80, balls: [10] }, { x: 115, balls: [10] }, { x: 125, balls: [10] }, { x: 300, balls: [10] }];
    pushStacks(stacks, 100, 10, 1);
    expect(stacks.map(({ x }) => x)).toEqual([80, 120, 140, 300]);
  });
});
