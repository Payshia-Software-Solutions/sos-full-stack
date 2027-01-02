"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { fitText, useDrawing } from "./drawing";
import type { Quality } from "./Look";
import { Boxes, type Box } from "./Racks";

type Three = [number, number, number];
const file = (name: string) => `/digital-pharmacy/${name}.glb`;

/** Who waits in the shop. The first ones matter most, as a slow device shows fewer. */
const GUESTS: { name: string; /** The model of a patient with the same look */ like: string; at: Three; turn: number; phone?: boolean }[] = [
  { name: "guest-1", like: "patient-4", at: [1.1, 0, -4.33], turn: 0.06 },
  { name: "guest-2", like: "patient-3", at: [2.46, 0, -4.31], turn: -0.1 },
  { name: "guest-3", like: "patient-6", at: [-1.05, 0, -4.45], turn: 0.25, phone: true },
  { name: "guest-4", like: "patient-2", at: [-2.75, 0, -2.75], turn: -1.35 },
];
const COUNT: Record<Quality, number> = { 0: 2, 1: 3, 2: 4 };
const waiting = (quality: Quality, patient: string) => GUESTS.slice(0, COUNT[quality]).filter((guest) => guest.like !== patient);
const hasPasserBy = (quality: Quality, patient: string) => quality === 2 && patient !== "patient-5";
/** The models of everybody but the patient */
export const guestFiles = (quality: Quality, patient: string) => [...waiting(quality, patient).map(({ name }) => name), ...(hasPasserBy(quality, patient) ? ["passer-by"] : [])].map((name) => `${name}.glb`);

/** The people and the extras are not needed to play. If they do not load, the shop goes on without them. */
export class Optional extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>; }
}

/** A person who does one thing again and again, and blinks */
function usePerson(name: string, still: boolean, every = 1) {
  const { scene, animations } = useLoader(GLTFLoader, file(name));
  const { mixer, faces } = useMemo(() => {
    const faces: THREE.Mesh[] = [];
    scene.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      // The bounds are those of the pose without animation
      mesh.frustumCulled = false;
      if (mesh.morphTargetInfluences) faces.push(mesh);
    });
    return { mixer: new THREE.AnimationMixer(scene), faces };
  }, [scene]);
  const offset = name.charCodeAt(name.length - 1) * 1.7;
  useEffect(() => {
    mixer.clipAction(animations[0]).play();
    mixer.setTime(offset % animations[0].duration);
    return () => { mixer.stopAllAction(); };
  }, [mixer, animations, offset]);
  const due = useRef({ frames: 0, time: 0 });
  useFrame(({ clock }, delta) => {
    // Nobody moves while the student looks at the racks
    if (still || !scene.parent?.visible) return;
    due.current.time += Math.min(delta, 1);
    due.current.frames += 1;
    if (due.current.frames < every) return;
    mixer.update(due.current.time);
    due.current = { frames: 0, time: 0 };
    const blink = (clock.elapsedTime + offset) % 4.3 < 0.14 ? 1 : 0;
    for (const face of faces) face.morphTargetInfluences![0] = blink;
  });
  return scene;
}

function Guest({ name, at, turn, phone, still, every }: (typeof GUESTS)[number] & { still: boolean; /** Moves once in so many frames */ every: number }) {
  const scene = usePerson(name, still, every);
  const device = useRef<THREE.Group>(null);
  const [hand, finger, head] = useMemo(() => ["Bip01_R_Hand", "Bip01_R_Finger2", "Bip01_Head"].map((bone) => scene.getObjectByName(bone)!), [scene]);
  useFrame(() => {
    if (!device.current) return;
    // In the palm, with the screen to the face
    const eyes = head.getWorldPosition(new THREE.Vector3());
    const palm = hand.getWorldPosition(new THREE.Vector3()).lerp(finger.getWorldPosition(new THREE.Vector3()), 0.95);
    device.current.position.copy(palm).add(eyes.clone().sub(palm).setLength(0.035));
    device.current.lookAt(eyes);
  });
  return (
    <>
      <primitive object={scene} position={at} rotation={[0, turn, 0]} />
      {phone && (
        <group ref={device}>
          <mesh castShadow><boxGeometry args={[0.072, 0.15, 0.009]} /><meshStandardMaterial color="#15181c" roughness={0.3} /></mesh>
          <mesh position={[0, 0, 0.005]}><planeGeometry args={[0.064, 0.138]} /><meshBasicMaterial color="#a9c8ff" /></mesh>
        </group>
      )}
    </>
  );
}

/** Someone goes past the window now and then, once from each side */
function PasserBy() {
  const scene = usePerson("passer-by", false);
  useFrame(({ clock }) => {
    // The walk was recorded at this speed, so the feet do not slide
    const way = (clock.elapsedTime * 1.01 + 4) % 52;
    const back = way >= 26;
    const x = -8 + (way % 26);
    scene.visible = x < 8.5;
    scene.position.set(back ? -x : x, 0, back ? -6.05 : -5.7);
    scene.rotation.y = back ? -Math.PI / 2 : Math.PI / 2;
  });
  return <primitive object={scene} />;
}

/** Everybody but the patient, and nobody who looks the same. Not drawn while the student looks at the racks. */
export function Guests({ quality, still, patient }: { quality: Quality; still: boolean; /** The 3D model of the patient */ patient: string }) {
  const group = useRef<THREE.Group>(null);
  const ahead = useRef(new THREE.Vector3());
  useFrame(({ camera }) => { if (group.current) group.current.visible = camera.getWorldDirection(ahead.current).z < 0.6; });
  return (
    <group ref={group}>
      {waiting(quality, patient).map((guest) => <Optional key={guest.name}><Guest {...guest} still={still} every={quality ? 1 : 3} /></Optional>)}
      {hasPasserBy(quality, patient) && !still && <Optional><PasserBy /></Optional>}
    </group>
  );
}

function CeilingFan({ still }: { still: boolean }) {
  const { scene } = useLoader(GLTFLoader, file("ceiling_fan"));
  const blades = useMemo(() => scene.getObjectByName("ceiling_fan_blades")!, [scene]);
  const top = useMemo(() => new THREE.Box3().setFromObject(scene).max.y, [scene]);
  useFrame((_, delta) => { if (!still) blades.rotation.y -= Math.min(delta, 0.1) * 5; });
  return <group position={[-1.7, 2.995 - top, -3.75]}><primitive object={scene} /></group>;
}

/** Shows the time of day */
function WallClock() {
  const { scene } = useLoader(GLTFLoader, file("wall_clock"));
  const hands = useMemo(() => ["hours", "minute", "second"].map((name) => scene.getObjectByName(`wall_clock_${name}_hand`)!), [scene]);
  useFrame(() => {
    const now = new Date();
    const seconds = now.getSeconds(), minutes = now.getMinutes() + seconds / 60;
    [((now.getHours() % 12) + minutes / 60) / 12, minutes / 60, seconds / 60].forEach((part, i) => { hands[i].rotation.z = -part * Math.PI * 2; });
  });
  return <primitive object={scene} position={[-1.55, 2.2, -4.92]} />;
}

const STAND: Three = [-1.75, 0, -2];
const GOODS = ["#e8837c", "#7fb7e6", "#8ccf9d", "#f2cf63", "#b79be0", "#f0a8c6"];
const ring = (make: (tier: number, side: number, slot: number) => Box | Box[]) =>
  [0, 1, 2, 3].flatMap((tier) => [0, 1, 2, 3].flatMap((side) => [-1, 0, 1].flatMap((slot) => make(tier, side, slot))));
/** A place on one side of the turning stand */
const onSide = (side: number, along: number, out: number, y: number): Three => {
  const turn = (side * Math.PI) / 2 + 0.5;
  return [Math.sin(turn) * out + Math.cos(turn) * along, y, Math.cos(turn) * out - Math.sin(turn) * along];
};

/** A turning stand with small goods, as in the middle of a shop */
function Stand() {
  const label = useDrawing(128, 170, "small goods", (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 128, 170);
    c.fillStyle = "#d5dbe0";
    c.fillRect(0, 0, 128, 44);
    c.fillStyle = "#3b4752";
    c.fillRect(14, 62, 88, 16);
    c.fillStyle = "#98a4ae";
    c.fillRect(14, 90, 66, 8);
    c.fillRect(14, 106, 78, 8);
  });
  const sign = useDrawing(360, 130, "stand sign", (c) => {
    c.fillStyle = "#d9a11f";
    c.fillRect(0, 0, 360, 130);
    c.fillStyle = "#1c1917";
    fitText(c, "විටමින්", 24, 62, 312, 50);
    fitText(c, "VITAMINS", 24, 110, 312, 34);
  });
  const { goods, trays } = useMemo(() => ({
    goods: ring((tier, side, slot) => ({
      size: [0.085, 0.15 + ((tier + side + slot + 1) % 3) * 0.018, 0.045], at: onSide(side, slot * 0.1, 0.15, 0.335 + tier * 0.25 + 0.085),
      turn: (side * Math.PI) / 2 + 0.5, color: GOODS[(tier * 2 + side + (slot + 1) * (tier % 2 ? 2 : 1)) % GOODS.length],
    })),
    trays: [0, 1, 2, 3].flatMap((tier) => [
      { size: [0.4, 0.012, 0.4], at: [0, 0.325 + tier * 0.25, 0], turn: 0.5 } as Box,
      ...[0, 1, 2, 3].map((side): Box => ({ size: [0.4, 0.045, 0.006], at: onSide(side, 0, 0.2, 0.345 + tier * 0.25), turn: (side * Math.PI) / 2 + 0.5 })),
    ]),
  }), []);
  return (
    <group position={STAND}>
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow><cylinderGeometry args={[0.2, 0.22, 0.04, 32]} /><meshStandardMaterial color="#3b4248" metalness={0.6} roughness={0.4} /></mesh>
      <mesh position={[0, 0.7, 0]} castShadow><cylinderGeometry args={[0.018, 0.018, 1.36, 16]} /><meshStandardMaterial color="#aeb8bf" metalness={0.9} roughness={0.3} /></mesh>
      <Boxes boxes={trays} shadow><meshStandardMaterial color="#eef0ee" roughness={0.5} /></Boxes>
      <Boxes boxes={goods} shadow><meshStandardMaterial map={label} roughness={0.55} /></Boxes>
      <mesh position={[0, 1.43, 0]} rotation={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.38, 0.14, 0.012]} /><meshStandardMaterial map={sign} roughness={0.5} />
      </mesh>
    </group>
  );
}

/** A scale to stand on, with its dial on a column */
function Scale() {
  const dial = useDrawing(256, 256, "scale", (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 256, 256);
    c.translate(128, 128);
    c.fillStyle = "#1f2937";
    for (let i = 0; i < 40; i++) {
      c.fillRect(-1.5, -118, 3, i % 5 ? 12 : 24);
      c.rotate(Math.PI / 20);
    }
    fitText(c, "kg", -18, 62, 60, 32);
    c.fillStyle = "#c0262d";
    c.fillRect(-3, -96, 6, 110);
    c.setTransform(1, 0, 0, 1, 0, 0);
  });
  const enamel = <meshPhysicalMaterial color="#e6ebea" roughness={0.35} clearcoat={0.5} />;
  return (
    <group position={[-1.64, 0, -4.68]} rotation={[0, 0.15, 0]}>
      <mesh position={[0, 0.045, 0.1]} castShadow receiveShadow><boxGeometry args={[0.32, 0.09, 0.44]} />{enamel}</mesh>
      <mesh position={[0, 0.093, 0.14]}><boxGeometry args={[0.27, 0.008, 0.32]} /><meshStandardMaterial color="#2b3036" roughness={0.9} /></mesh>
      <mesh position={[0, 0.6, -0.08]} castShadow><boxGeometry args={[0.09, 1.1, 0.06]} />{enamel}</mesh>
      <mesh position={[0, 1.2, -0.06]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.15, 0.15, 0.08, 40]} />{enamel}</mesh>
      <mesh position={[0, 1.2, -0.018]}><circleGeometry args={[0.132, 40]} /><meshStandardMaterial map={dial} roughness={0.3} /></mesh>
    </group>
  );
}

/** The number that is served now, in lights */
function NumberBoard() {
  const board = useDrawing(512, 300, "number", (c) => {
    c.fillStyle = "#0c0f12";
    c.fillRect(0, 0, 512, 300);
    c.fillStyle = "#f4f7f6";
    fitText(c, "දැන් අංකය  NOW SERVING", 28, 62, 456, 40);
    c.fillStyle = "#ff4b3a";
    c.textAlign = "center";
    c.font = "700 200px 'Courier New', monospace";
    c.fillText("024", 256, 250);
    c.textAlign = "left";
  });
  return (
    <group position={[-0.62, 2.72, -4.88]}>
      <mesh castShadow><boxGeometry args={[0.66, 0.4, 0.06]} /><meshStandardMaterial color="#1c2126" roughness={0.4} /></mesh>
      <mesh position={[0, 0, 0.031]}><planeGeometry args={[0.62, 0.363]} /><meshBasicMaterial map={board} /></mesh>
    </group>
  );
}

/** Small things on the counter: lozenges to take along, and hand gel */
function CounterThings() {
  const card = useDrawing(300, 150, "lozenges", (c) => {
    c.fillStyle = "#1c7c4c";
    c.fillRect(0, 0, 300, 150);
    c.fillStyle = "#ffffff";
    fitText(c, "කැස්ස පෙති", 18, 70, 264, 48);
    fitText(c, "COUGH LOZENGES", 18, 122, 264, 30);
  });
  const gel = useDrawing(256, 128, "gel", (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#1d6fa5";
    c.fillRect(0, 0, 256, 34);
    fitText(c, "GEL", 100, 88, 60, 34);
  });
  const sweets = useMemo(() => [0, 1, 2].flatMap((row) => [-1.5, -0.5, 0.5, 1.5].map((slot): Box => ({
    size: [0.036, 0.055, 0.018], at: [slot * 0.041, 0.045 + row * 0.018, 0.045 - row * 0.034], turn: (slot * 7 + row) % 0.2, color: ["#e9f7ec", "#ffe9a8", "#ffd1c4"][row],
  }))), []);
  return (
    <>
      <group position={[-0.62, 1, -0.22]} rotation={[0, 0.2, 0]}>
        <mesh position={[0, 0.012, 0]} castShadow><boxGeometry args={[0.18, 0.024, 0.13]} /><meshStandardMaterial color="#1c7c4c" roughness={0.6} /></mesh>
        <mesh position={[0, 0.03, 0.064]} castShadow><boxGeometry args={[0.18, 0.04, 0.004]} /><meshStandardMaterial color="#1c7c4c" roughness={0.6} /></mesh>
        <mesh position={[0, 0.115, -0.06]} castShadow><boxGeometry args={[0.18, 0.09, 0.004]} /><meshStandardMaterial map={card} roughness={0.6} /></mesh>
        <mesh position={[0, 0.04, -0.06]}><boxGeometry args={[0.18, 0.08, 0.003]} /><meshStandardMaterial color="#1c7c4c" roughness={0.6} /></mesh>
        <Boxes boxes={sweets} shadow><meshStandardMaterial roughness={0.35} /></Boxes>
      </group>
      <group position={[0.44, 1, -0.24]} rotation={[0, -0.15, 0]}>
        <mesh position={[0, 0.06, 0]} rotation={[0, Math.PI, 0]} castShadow><cylinderGeometry args={[0.03, 0.032, 0.12, 28]} /><meshPhysicalMaterial map={gel} roughness={0.2} clearcoat={0.5} /></mesh>
        <mesh position={[0, 0.132, 0]} castShadow><cylinderGeometry args={[0.009, 0.016, 0.03, 16]} /><meshStandardMaterial color="#f2f4f3" roughness={0.4} /></mesh>
        <mesh position={[0, 0.152, 0.014]} castShadow><boxGeometry args={[0.014, 0.01, 0.052]} /><meshStandardMaterial color="#f2f4f3" roughness={0.4} /></mesh>
      </group>
    </>
  );
}

/** What a shop has in front of the counter */
export function ShopFront({ still }: { still: boolean }) {
  return (
    <>
      <Stand />
      <Scale />
      <NumberBoard />
      <CounterThings />
      <mesh position={[-2.3, 0.008, -4.4]} receiveShadow><boxGeometry args={[1, 0.014, 0.6]} /><meshStandardMaterial color="#3f4a45" roughness={1} /></mesh>
      <Optional><CeilingFan still={still} /></Optional>
      <Optional><WallClock /></Optional>
    </>
  );
}
