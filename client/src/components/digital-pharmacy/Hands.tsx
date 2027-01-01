"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Medicine, Session } from "@/lib/digital-pharmacy";
import { fitText, useDrawing } from "./drawing";
import { Pack } from "./Pack";
import { SEALING } from "./Cover";
import { READS_AFTER, Scanner } from "./Till";

type Side = "left" | "right";
type Carried = "scanner" | "cash" | "bag" | null;

/** Where a hand is, as the student sees it: x to the right, y up, z towards the student. Angles turn the hand of that side. */
interface Pose { at: [number, number, number]; turn: [number, number, number]; grip: number; point: number }

const REST: Record<Side, Pose> = {
  right: { at: [0.23, -0.25, -0.44], turn: [0.5, 0.32, 0.12], grip: 0.15, point: 0 },
  left: { at: [-0.23, -0.25, -0.44], turn: [0.5, -0.32, -0.12], grip: 0.15, point: 0 },
};
const HOLDS_PAPER: Pose = { at: [-0.3, -0.285, -0.43], turn: [0.95, -0.35, 1.0], grip: 0.75, point: 0 };
const HOLDS_PACK: Pose = { at: [0.225, -0.2, -0.43], turn: [0.55, 0.55, -1.0], grip: 0.55, point: 0 };
/** The fist round the handle of the barcode scanner */
const HOLDS_SCANNER: Pose = { at: [0.22, -0.2, -0.46], turn: [0.25, 0.25, 0.2], grip: 0.8, point: 0 };
/** How far the prescription moves to be read: to the middle, up, and nearer */
const RAISED = new THREE.Vector3(0.13, 0.16, 0.13);
/** An arm is not longer than this */
const REACH = 0.72;
/** Where the elbow is, seen from what the hand reaches for: below and to the side, so little of the view is covered */
const ELBOW: Record<Side, THREE.Vector3> = { right: new THREE.Vector3(0.14, -0.5, 0.36), left: new THREE.Vector3(-0.14, -0.5, 0.36) };
const AHEAD = new THREE.Vector3(0, 0, -1);

interface Gesture { side: Side; target: THREE.Vector3; start: number; seconds: number; carries: Carried; point: boolean }

function Arm({ side, arm }: { side: Side; arm: React.RefObject<THREE.Group> }) {
  const { scene } = useLoader(GLTFLoader, "/digital-pharmacy/hand.glb");
  const hand = useMemo(() => {
    const mesh = (scene.getObjectByName("hand") as THREE.Mesh).clone();
    mesh.morphTargetInfluences = [0, 0];
    mesh.name = `${side}-hand`;
    return mesh;
  }, [scene, side]);
  // The sleeve of a white coat, a little wider at the elbow, with a hem
  const sleeve = useMemo(() => new THREE.LatheGeometry(
    [[0.9, 0.012], [0.98, 0], [1.03, 0.004], [1.04, 0.03], [1, 0.034], [1, 0.1], [1.04, 0.2], [1.08, 0.3], [1.15, 0.5], [1.2, 1.1]].map(([r, z]) => new THREE.Vector2(r * 0.052, z)), 28,
  ).rotateX(Math.PI / 2).scale(1, 0.78, 1).translate(0.003, -0.006, -0.024), []);
  useEffect(() => () => sleeve.dispose(), [sleeve]);
  return (
    <group ref={arm}>
      {/* The left hand is the right one in a mirror */}
      <group scale={[side === "left" ? -1 : 1, 1, 1]}>
        <primitive object={hand} />
        <mesh geometry={sleeve}><meshPhysicalMaterial color="#f3f5f4" roughness={0.85} sheen={0.3} side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  );
}

interface HandsProps {
  session: Session | null;
  /** The patient has given the prescription */
  hasPaper: boolean;
  /** Stands close to the packs, so the paper must not cover them */
  atRack: boolean;
  held: Medicine | null;
  /** The cover that is being scanned, and where it stands */
  scanning: number | null;
  coverSpot: (item: number) => THREE.Vector3 | undefined;
  /** Pixels at the bottom of the picture that lie under the controls */
  covered: number;
  /** The student hands the bag over */
  gives: boolean;
  /** How many times the student has taken something out of the hand of the patient */
  takes: number;
  /** The eyes are close to a screen, or are those of the patient */
  away: boolean;
  rackSpot: (medicine: number) => THREE.Vector3 | undefined;
  still: boolean;
}

/** The student's own hands, in the white coat. They take, hold and give what the step needs. */
export function Hands({ session, hasPaper, atRack, held, scanning, coverSpot, covered, gives, takes, away, rackSpot, still }: HandsProps) {
  const body = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const paper = useRef<THREE.Group>(null);
  const pack = useRef<THREE.Group>(null);
  const things = useRef<Record<string, THREE.Object3D | null>>({});
  const gestures = useRef<Gesture[]>([]);
  const shown = useRef({ paper: 0, pack: 0 });
  const clock = useRef(0);
  const low = useRef(0);
  /** Held up to the eyes, to read it. A tap on the paper changes it. */
  const raised = useRef(false);
  const lift = useRef(0);
  const raise = useRef(0);

  const reach = (side: Side, target: THREE.Vector3 | undefined, seconds: number, carries: Carried = null, point = false) => {
    if (!target || still) return;
    gestures.current = [...gestures.current.filter((one) => one.side !== side), { side, target, seconds, carries, point, start: clock.current }];
  };

  const step = session?.step;
  const status = session?.status;
  const sealed = session?.items.filter((item) => item.labelled).at(-1)?.id;
  const beam = useRef<THREE.Mesh>(null);
  const before = useRef({ gives, takes, sealed, scanning, step, status, held: held?.id });
  useEffect(() => {
    const was = before.current;
    before.current = { gives, takes, sealed, scanning, step, status, held: held?.id };
    if (takes > was.takes) reach("right", new THREE.Vector3(-0.15, 1.28, -0.5), 1.1);
    if (held || !readsPaper) raised.current = false;
    if (held && held.id !== was.held) reach("right", rackSpot(held.id), 0.9);
    // Presses the flap of the cover down
    if (sealed && sealed !== was.sealed && step !== "bill") reach("right", coverSpot(sealed)?.add(new THREE.Vector3(0.05, 0.24, 0.06)), SEALING * 1.05, null, true);
    if (scanning && scanning !== was.scanning) reach("right", coverSpot(scanning)?.add(new THREE.Vector3(0.05, 0.03, 0.28)), 1.3, "scanner");
    if (status === "completed" && was.status === "active" && session?.bill?.method === "cash")       reach("right", new THREE.Vector3(0.24, 1.2, 0.35), 2, "cash");
    if (gives && !was.gives) reach("left", new THREE.Vector3(-0.16, 1.42, 0.1), 2.4, "bag");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gives, takes, sealed, scanning, step, status, held]);

  const readsPaper = hasPaper && step === "pick" && status === "active";
  const lines = session?.items.map((item) => `${item.picked ? "✓ " : ""}${item.rx_line.replace(/ {2,}/g, "  ")}`) ?? [];
  const print = useDrawing(420, 560, `${session?.patient.name}|${session?.date}|${lines.join("|")}`, (c) => {
    c.fillStyle = "#fffdf6";
    c.fillRect(0, 0, 420, 560);
    c.fillStyle = "#17594f";
    fitText(c, session?.patient.doctor ?? "", 26, 52, 260, 30);
    c.fillRect(26, 70, 368, 3);
    c.fillStyle = "#1e293b";
    fitText(c, `${session?.patient.name}, ${session?.patient.age} years`, 26, 112, 250, 24);
    fitText(c, session?.date ?? "", 290, 112, 104, 20, 400);
    fitText(c, "Rx", 26, 162, 80, 42);
    const gap = Math.min(66, 200 / Math.max(1, lines.length));
    lines.forEach((line, i) => {
      c.fillStyle = line.startsWith("✓") ? "#15803d" : "#1e3a8a";
      const [name, dose = ""] = line.split(/(?<=mg|ml|mcg) {2}/);
      // The thumb is on the lower part, so the lines stay above it
      const y = 204 + i * gap;
      fitText(c, name, 26, y, 368, 28);
      fitText(c, dose, 46, y + 28, 340, 23, 400);
    });
  });
  const cross = useDrawing(160, 200, "bag", (c) => {
    c.fillStyle = "#f7f5ee";
    c.fillRect(0, 0, 160, 200);
    c.fillStyle = "#17845f";
    c.fillRect(66, 50, 28, 84);
    c.fillRect(38, 78, 84, 28);
    fitText(c, "PHARMACY", 28, 170, 104, 20);
  });
  // The last pack stays in the hand while the hand goes down
  const lastHeld = useRef(held);
  if (held) lastHeld.current = held;

  useFrame(({ camera, clock: time, size }, rawDelta) => {
    if (!body.current) return;
    const delta = Math.min(rawDelta, 0.1);
    const now = (clock.current = time.elapsedTime);
    body.current.position.copy(camera.position);
    body.current.quaternion.copy(camera.quaternion);
    body.current.updateMatrixWorld();
    body.current.visible = !away;
    // In a narrow picture the hands come closer together, and with a wide lens they stay as large as before
    const lens = Math.tan((((camera as THREE.PerspectiveCamera).fov ?? 50) * Math.PI) / 360) / Math.tan((25 * Math.PI) / 180);
    const wide = Math.min(1, size.width / size.height / 1.3);
    low.current = THREE.MathUtils.damp(low.current, atRack ? 0.075 : 0, still ? 1000 : 4, delta);
    lift.current = THREE.MathUtils.damp(lift.current, raised.current ? 1 : 0, still ? 1000 : 6, delta);
    const up = lift.current;
    // On a phone the controls are as wide as the picture, so the paper is held above them
    const clear = wide < 0.85 && !atRack ? (covered / size.height) * 0.3 * lens : 0;
    raise.current = THREE.MathUtils.damp(raise.current, clear, still ? 1000 : 5, delta);
    gestures.current = gestures.current.filter((one) => now - one.start < one.seconds);
    for (const thing of Object.values(things.current)) if (thing) thing.visible = false;

    for (const side of ["left", "right"] as const) {
      const arm = (side === "left" ? left : right).current;
      const hand = arm?.getObjectByName(`${side}-hand`) as THREE.Mesh | undefined;
      if (!arm || !hand) continue;
      const pose = side === "left" ? (readsPaper ? HOLDS_PAPER : REST.left) : held ? HOLDS_PACK : step === "bill" ? HOLDS_SCANNER : REST.right;
      const at = new THREE.Vector3(...pose.at);
      if (side === "left" && readsPaper) at.y -= low.current * (1 - up);
      at.x *= wide * lens;
      if (side === "left" && readsPaper) at.add(RAISED.clone().multiplyScalar(up));
      if (side === "left" && readsPaper) at.y += (raise.current / lens) * (1 - up);
      at.y = at.y * lens + Math.sin(now * 1.3 + (side === "left" ? 0.6 : 0)) * 0.0025;
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...pose.turn));
      let { grip, point } = pose;
      const gesture = gestures.current.find((one) => one.side === side);
      if (gesture) {
        const part = (now - gesture.start) / gesture.seconds;
        // Out, a short stay, and back
        const out = THREE.MathUtils.smoothstep(part, 0, 0.42) * (1 - THREE.MathUtils.smoothstep(part, 0.6, 1));
        const goal = body.current.worldToLocal(gesture.target.clone());
        if (goal.length() > REACH) goal.setLength(REACH);
        // The arm points from the elbow to the thing, so the sleeve stays low and never covers the view
        const along = ELBOW[side].clone().negate().normalize();
        // The fingers, and not the wrist, get there
        goal.addScaledVector(along, -0.14);
        at.lerp(goal, out);
        const aim = new THREE.Quaternion().setFromUnitVectors(AHEAD, along).multiply(new THREE.Quaternion().setFromAxisAngle(AHEAD, side === "left" ? -0.5 : 0.5));
        turn.slerp(aim, out);
        if (gesture.point) point = Math.max(point, out);
        else if (gesture.carries !== "scanner") grip = THREE.MathUtils.lerp(grip, part > 0.4 ? 0.9 : 0.2, out);
        const thing = gesture.carries && things.current[gesture.carries];
        if (thing && part < 0.72) thing.visible = true;
      }
      const ease = still ? 1 : 1 - Math.exp(-11 * delta);
      arm.position.lerp(at, ease);
      arm.quaternion.slerp(turn, ease);
      const shape = hand.morphTargetInfluences!;
      shape[0] += (grip * (1 - point) - shape[0]) * ease;
      shape[1] += (point - shape[1]) * ease;
    }

    if (things.current.scanner) things.current.scanner.visible = step === "bill";
    const scan = gestures.current.find((one) => one.carries === "scanner");
    if (beam.current) beam.current.visible = !!scan && now - scan.start > READS_AFTER / 1000 - 0.16 && now - scan.start < READS_AFTER / 1000 + 0.3;

    const taking = gestures.current.some((one) => one.side === "right" && !one.carries && now - one.start < one.seconds * 0.5);
    const rate = still ? 1000 : 9;
    shown.current.paper = THREE.MathUtils.damp(shown.current.paper, readsPaper && !taking ? 1 : 0, rate, delta);
    shown.current.pack = THREE.MathUtils.damp(shown.current.pack, held && !taking ? 1 : 0, rate, delta);
    if (paper.current) {
      const part = shown.current.paper;
      paper.current.visible = part > 0.02;
      paper.current.position.set(-0.215 * wide * lens, (-0.16 - low.current * (1 - up) - (1 - part) * 0.25 + RAISED.y * up) * lens + raise.current * (1 - up), -0.47 + RAISED.z * up);
      paper.current.position.x += RAISED.x * up;
      paper.current.rotation.set(-0.25 * (1 - up), 0.22 * (1 - up), 0.06 * (1 - up));
    }
    if (pack.current) {
      const part = shown.current.pack;
      pack.current.visible = part > 0.02;
      pack.current.position.set(0.115 * wide * lens, (-0.145 - (1 - part) * 0.25) * lens, -0.5);
    }
  });

  return (
    <group ref={body}>
      <Arm side="left" arm={left} />
      <Arm side="right" arm={right} />
      <group
        ref={paper} visible={false}
        onClick={(event) => { if (!readsPaper) return; event.stopPropagation(); raised.current = !raised.current; }}
        onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}
      >
        <mesh><boxGeometry args={[0.15, 0.2, 0.0008]} /><meshStandardMaterial color="#fffdf6" roughness={0.9} /></mesh>
        <mesh position={[0, 0, 0.0008]}><planeGeometry args={[0.15, 0.2]} /><meshStandardMaterial map={print} roughness={0.9} /></mesh>
      </group>
      <group ref={pack} visible={false} rotation={[-0.2, -0.18, 0.03]} scale={0.46}>
        {lastHeld.current && <Pack medicine={lastHeld.current} />}
      </group>
      <Carry arm={right}>
        <group ref={(it) => { things.current.scanner = it; }} visible={false} position={[-0.01, 0.005, -0.09]}>
          <Scanner beam={beam} />
        </group>
        <group ref={(it) => { things.current.cash = it; }} visible={false} position={[-0.03, -0.05, -0.16]} rotation={[-0.5, 0.2, 0]}>
          {["#3f8f6b", "#c98a3d"].map((color, i) => (
            <mesh key={color} position={[i * 0.012, i * 0.008, i * 0.002]} rotation={[0, 0, i * 0.16]}><planeGeometry args={[0.13, 0.062]} /><meshStandardMaterial color={color} roughness={0.85} side={THREE.DoubleSide} /></mesh>
          ))}
        </group>
      </Carry>
      <Carry arm={left} upright>
        <group ref={(it) => { things.current.bag = it; }} visible={false} position={[0.05, -0.06, -0.15]} rotation={[0, 0.2, 0]}>
          <mesh><boxGeometry args={[0.17, 0.21, 0.07]} /><meshStandardMaterial map={cross} roughness={0.9} /></mesh>
        </group>
      </Carry>
    </group>
  );
}

/** Goes along with an arm, but is not mirrored with the left one */
function Carry({ arm, upright, children }: { arm: React.RefObject<THREE.Group>; /** Hangs down, however the hand turns */ upright?: boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current || !arm.current) return;
    group.current.position.copy(arm.current.position);
    if (!upright) group.current.quaternion.copy(arm.current.quaternion);
  });
  return <group ref={group}>{children}</group>;
}
