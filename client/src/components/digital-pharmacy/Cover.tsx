"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { TIMES, MEALS, doseText, type Draft, type DoseTime, type Meal, type Medicine, type SessionItem } from "@/lib/digital-pharmacy";
import { TEXT, type Language } from "@/lib/digital-pharmacy-text";
import { fitText, useDrawing } from "./drawing";
import { Pack, PACK } from "./Pack";
import { READS_AFTER } from "./Till";

/** The paper cover that the medicine goes into, with the guide for the patient on it */
export const COVER = { width: 0.2, height: 0.26, depth: 0.05 };
const W = 640, H = 832;
/** The parts of the guide on the paper, in pixels: the same places are drawn and tapped */
const ROWS = { top: 262, height: 92 };
const MEAL = { top: 650, height: 92 };
/** How much of its full size a pack has on the counter, and in the cover */
export const COUNTER_PACK = 0.62;
const IN_COVER = 0.4;
/** Seconds: the pack goes over the cover and down into it, and then the flap closes */
export const SEALING = 1.5;
const SUN = ["#f59e0b", "#eab308", "#ea580c", "#334155"];

/** What a tap on the guide means */
export type GuideTap = { time: DoseTime } | { meal: Meal };
const tapped = (uv: THREE.Vector2): GuideTap | null => {
  const x = uv.x * W, y = (1 - uv.y) * H;
  const row = Math.floor((y - ROWS.top) / ROWS.height);
  if (row >= 0 && row < TIMES.length) return { time: TIMES[row] };
  return y > MEAL.top && y < MEAL.top + MEAL.height ? { meal: MEALS[Math.min(MEALS.length - 1, Math.floor((x / W) * MEALS.length))] } : null;
};

interface CoverProps {
  item: SessionItem;
  medicine: Medicine & { quantity: number };
  language: Language;
  /** Waits as a pack, is being filled, or is closed */
  phase: "waits" | "open" | "closed";
  draft: Draft;
  wrong: string[];
  spot: THREE.Vector3;
  still: boolean;
  onGuide: (tap: GuideTap) => void;
  /** The scanner points at it */
  scanned: boolean;
  /** Set when a tap scans the cover */
  onScan: (() => void) | null;
}

/** One medicine on the counter: first the pack, then the pack beside its open cover, then the closed cover */
export function CoverItem({ item, medicine, language, phase, draft, wrong, spot, still, scanned, onGuide, onScan }: CoverProps) {
  const t = TEXT[language];
  const group = useRef<THREE.Group>(null);
  const pack = useRef<THREE.Group>(null);
  const cover = useRef<THREE.Group>(null);
  const flap = useRef<THREE.Group>(null);
  const line = useRef<THREE.Mesh>(null);
  const lit = useRef(0);
  // A cover that is closed when the page loads does not close again
  const sealed = useRef(phase === "closed" ? SEALING : 0);
  const shown = useRef(phase === "waits" ? 0 : 1);
  const guide: Draft = item.label ? { doses: item.label, meal: item.label.meal } : draft;
  const key = `${medicine.id}|${language}|${TIMES.map((time) => guide.doses[time])}|${guide.meal}|${wrong}|${item.labelled}`;
  const front = useDrawing(W, H, key, (c) => {
    c.fillStyle = "#fbf7ea";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#17594f";
    c.fillRect(0, 0, W, 96);
    c.fillStyle = "#ffffff";
    c.fillRect(34, 40, 44, 16);
    c.fillRect(48, 26, 16, 44);
    fitText(c, t.title, 100, 64, 500, 42);
    c.fillStyle = "#111827";
    fitText(c, `${medicine.name} ${medicine.strength}`, 34, 164, 572, 52);
    c.fillStyle = "#475569";
    fitText(c, `${medicine.form}  ×  ${medicine.quantity}`, 34, 218, 572, 36, 400);
    TIMES.forEach((time, i) => {
      const y = ROWS.top + i * ROWS.height;
      const bad = wrong.includes(time);
      c.fillStyle = bad ? "#fee2e2" : i % 2 ? "#f3ecd6" : "#faf3de";
      c.fillRect(24, y, W - 48, ROWS.height - 6);
      c.fillStyle = SUN[i];
      c.beginPath();
      c.arc(66, y + 43, 20, 0, Math.PI * 2);
      c.fill();
      if (time === "night") {
        // A moon: a piece of the circle is taken away
        c.fillStyle = bad ? "#fee2e2" : "#f3ecd6";
        c.beginPath();
        c.arc(76, y + 36, 17, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = bad ? "#b91c1c" : "#1f2937";
      fitText(c, t[time], 108, y + 57, 180, 38);
      const dose = guide.doses[time];
      c.strokeStyle = "#a8a08a";
      c.lineWidth = 3;
      c.strokeRect(W - 178, y + 10, 138, 66);
      c.fillStyle = dose ? "#1d4ed8" : "#b9b19b";
      fitText(c, dose ? doseText(dose, medicine.form) : "–", W - 152, y + 60, 104, 50);
      // The tablets themselves
      if (medicine.form !== "Syrup") for (let n = 0; n < Math.min(4, Math.ceil(dose)); n++) {
        c.fillStyle = medicine.color;
        c.beginPath();
        if (dose - n < 1) c.arc(312 + n * 36, y + 43, 14, Math.PI / 2, Math.PI * 1.5);
        else c.arc(312 + n * 36, y + 43, 14, 0, Math.PI * 2);
        c.fill();
      }
    });
    MEALS.forEach((meal, i) => {
      const x = 24 + i * 149, on = guide.meal === meal;
      c.fillStyle = on ? "#17594f" : wrong.includes("meal") ? "#fee2e2" : "#efe8d2";
      c.fillRect(x, MEAL.top, 145, MEAL.height);
      c.fillStyle = on ? "#ffffff" : "#475569";
      const words = t[meal].split(" "), half = Math.ceil(words.length / 2);
      fitText(c, words.slice(0, half).join(" "), x + 10, MEAL.top + 39, 125, 28);
      fitText(c, words.slice(half).join(" "), x + 10, MEAL.top + 73, 125, 28);
    });
    c.fillStyle = "#1e293b";
    for (let i = 0; i < 44; i++) c.fillRect(200 + i * 5.4, 764, ((i * 7 + medicine.id) % 3) + 1.4, 46);
  });
  // A paper bag, a little fuller in the middle
  const paper = useMemo(() => {
    const shape = new THREE.PlaneGeometry(COVER.width, COVER.height, 12, 16);
    const at = shape.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) / (COVER.width / 2), y = at.getY(i) / (COVER.height / 2);
      at.setZ(i, (1 - x ** 4) * (y > 0 ? 1 - y ** 6 * 0.35 : 1 - y ** 4) * (COVER.depth / 2));
    }
    shape.computeVertexNormals();
    return shape;
  }, []);
  useEffect(() => () => paper.dispose(), [paper]);

  useFrame((_, rawDelta) => {
    if (!group.current || !pack.current || !cover.current || !flap.current) return;
    const delta = Math.min(rawDelta, 0.1);
    const rate = still ? 1000 : 7;
    if (group.current.position.lengthSq() === 0) group.current.position.copy(spot);
    for (const axis of ["x", "y", "z"] as const) group.current.position[axis] = THREE.MathUtils.damp(group.current.position[axis], spot[axis], rate, delta);
    sealed.current = phase === "closed" ? (still ? SEALING : Math.min(SEALING, sealed.current + delta)) : 0;
    shown.current = THREE.MathUtils.damp(shown.current, phase === "waits" ? 0 : 1, rate, delta);
    const part = sealed.current / SEALING;
    const over = THREE.MathUtils.smoothstep(part, 0, 0.35), into = THREE.MathUtils.smoothstep(part, 0.35, 0.65), close = THREE.MathUtils.smoothstep(part, 0.68, 0.9);

    cover.current.visible = shown.current > 0.02;
    cover.current.scale.setScalar(Math.max(0.01, shown.current));
    pack.current.visible = part < 0.66;
    pack.current.position.set(
      -0.27 * shown.current * (1 - over),
      (PACK.height * COUNTER_PACK) / 2 + THREE.MathUtils.lerp(0, COVER.height + 0.03, over) - into * (COVER.height * 0.62 + 0.03),
      0,
    );
    pack.current.scale.setScalar(THREE.MathUtils.lerp(COUNTER_PACK, IN_COVER, over));
    // The red line of the scanner runs over the barcode
    lit.current = scanned ? lit.current + delta : 0;
    if (line.current) line.current.visible = lit.current > READS_AFTER / 1000 - 0.16 && lit.current < READS_AFTER / 1000 + 0.35;
    flap.current.rotation.x = THREE.MathUtils.lerp(-0.5, 3.02, close);
  });

  const press = (event: ThreeEvent<MouseEvent>) => {
    if (onScan) {
      event.stopPropagation();
      onScan();
    } else if (phase === "open" && event.uv) {
      const tap = tapped(event.uv);
      if (!tap) return;
      event.stopPropagation();
      onGuide(tap);
    }
  };
  const canTap = !!onScan || phase === "open";
  useEffect(() => { if (!canTap) document.body.style.cursor = ""; }, [canTap]);

  return (
    <group ref={group} rotation={[-0.12, 0, 0]}>
      <group ref={pack}><Pack medicine={medicine} /></group>
      <group ref={cover} visible={false}>
        <group position={[0, COVER.height / 2, 0]}>
          <mesh geometry={paper} castShadow receiveShadow onClick={press} onPointerOver={() => { if (canTap) document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
            <meshStandardMaterial map={front} color="#d2cdc2" roughness={0.95} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={paper} rotation={[0, Math.PI, 0]} castShadow><meshStandardMaterial color="#efe6cc" roughness={0.95} side={THREE.DoubleSide} /></mesh>
        </group>
        <mesh ref={line} visible={false} position={[0, 0.014, 0.018]}><planeGeometry args={[0.17, 0.0035]} /><meshBasicMaterial color={[9, 0.3, 0.25]} /></mesh>
        <group ref={flap} position={[0, COVER.height, -0.002]}>
          <mesh position={[0, 0.02, 0]} castShadow><planeGeometry args={[COVER.width * 0.98, 0.04]} /><meshStandardMaterial color="#e9dfc2" roughness={0.95} side={THREE.DoubleSide} /></mesh>
        </group>
      </group>
    </group>
  );
}
