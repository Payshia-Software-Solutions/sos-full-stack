"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Medicine, ShelfMedicine } from "@/lib/digital-pharmacy";
import { fitText, useDrawing } from "./drawing";
import { Pack, PACK } from "./Pack";
import type { RoomTextures } from "./Room";

/** z is the front of the packs. The racks stand against the wall behind the student. */
export const RACK = { width: 1.2, gap: 1.25, z: 4.5, bottom: 0.7, columns: 3 };
const CELL = { width: 0.37, height: 0.335 };
const SCALE = 0.72;
const COLORS: Record<string, string> = { antibiotic: "#b4232f", pain: "#1d5fa8", allergy: "#15803d", stomach: "#b7791f", chronic: "#6b3fa0", other: "#475569" };

export interface RackPlace {
  name: string;
  x: number;
  rows: number;
  height: number;
  middle: number;
  spots: { medicine: ShelfMedicine; at: THREE.Vector3 }[];
}

/** Works out where each rack and each pack stands. The student looks along +z there, so the first one is at +x. */
export const rackPlaces = (racks: { name: string; medicines: ShelfMedicine[] }[]): RackPlace[] => {
  const rows = Math.max(3, ...racks.map((rack) => Math.ceil(rack.medicines.length / RACK.columns)));
  const height = rows * CELL.height;
  return racks.map((rack, i) => {
    const x = ((racks.length - 1) / 2 - i) * RACK.gap;
    return {
      name: rack.name, x, rows, height, middle: RACK.bottom + height / 2,
      spots: rack.medicines.map((medicine, k) => ({
        medicine,
        at: new THREE.Vector3(
          x + ((RACK.columns - 1) / 2 - (k % RACK.columns)) * CELL.width,
          RACK.bottom + (rows - 1 - Math.floor(k / RACK.columns)) * CELL.height + 0.012 + (PACK.height * SCALE) / 2,
          RACK.z,
        ),
      })),
    };
  });
};

function RackPack({ medicine, at, active, held, onPick }: { medicine: Medicine; at: THREE.Vector3; active: boolean; held: boolean; onPick: (medicine: Medicine) => void }) {
  const front = useRef<THREE.Group>(null);
  const [over, setOver] = useState(false);
  const lit = active && over && !held;
  useEffect(() => {
    if (!lit) return;
    document.body.style.cursor = "pointer";
    return () => { document.body.style.cursor = ""; };
  }, [lit]);
  useFrame((_, delta) => {
    if (front.current) front.current.position.z = THREE.MathUtils.damp(front.current.position.z, lit ? 0.07 : held ? -PACK.depth - 0.06 : 0, held ? 1000 : 10, delta);
  });
  return (
    <group
      position={at} rotation={[0, Math.PI, 0]} scale={SCALE}
      onClick={(event) => { if (!active) return; event.stopPropagation(); onPick(medicine); }}
      onPointerOver={() => setOver(true)} onPointerOut={() => setOver(false)}
    >
      {/* With the front one in the student's hand, the next one behind it is seen */}
      <group ref={front}><Pack medicine={medicine} flat /></group>
    </group>
  );
}

interface RacksProps {
  textures: RoomTextures;
  places: RackPlace[];
  names: Record<string, string>;
  /** The rack the student stands at */
  current: string | null;
  active: boolean;
  held: number | null;
  onRack: (rack: string) => void;
  onPick: (medicine: Medicine) => void;
}

function Rack({ place, name, shown, current, active, held, onRack, onPick }: Omit<RacksProps, "places" | "names" | "textures"> & { place: RackPlace; name: string; /** How many packs are there already */ shown: number }) {
  const [over, setOver] = useState(false);
  const color = COLORS[place.name] ?? COLORS.other;
  const callsOut = active && over && current !== place.name;
  useEffect(() => {
    if (!callsOut) return;
    document.body.style.cursor = "pointer";
    return () => { document.body.style.cursor = ""; };
  }, [callsOut]);
  const sign = useDrawing(768, 130, `${place.name}|${name}`, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 768, 130);
    c.fillStyle = "#ffffff";
    c.fillRect(34, 56, 54, 18);
    c.fillRect(52, 38, 18, 54);
    fitText(c, name, 116, 88, 620, 62);
  });
  const top = RACK.bottom + place.height;
  return (
    <group
      onClick={(event) => { if (!active || current === place.name) return; event.stopPropagation(); onRack(place.name); }}
      onPointerOver={() => setOver(true)} onPointerOut={() => setOver(false)}
    >
      <group position={[place.x, 0, RACK.z]}>
        {/* Takes the taps for the whole rack */}
        <mesh position={[0, top / 2, 0.14]} visible={false}><boxGeometry args={[RACK.width, top, 0.3]} /></mesh>
        {/* The name, over the packs */}
        <mesh position={[0, top + 0.12, -0.085]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[RACK.width, 0.2]} />
          <meshStandardMaterial map={sign} emissiveMap={sign} emissive="#ffffff" emissiveIntensity={callsOut ? 0.75 : 0.3} roughness={0.4} />
        </mesh>
      </group>
      {place.spots.slice(0, shown).map(({ medicine, at }) => (
        <RackPack key={medicine.id} medicine={medicine} at={at} active={active && current === place.name} held={held === medicine.id} onPick={onPick} />
      ))}
    </group>
  );
}

export type Box = { size: [number, number, number]; at: [number, number, number]; turn?: number; color?: string };

/** Many boxes of one material, drawn in one go */
export function Boxes({ boxes, shadow, children }: { boxes: Box[]; shadow?: boolean; children: React.ReactNode }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const place = new THREE.Object3D();
    const color = new THREE.Color();
    boxes.forEach((box, i) => {
      place.position.set(...box.at);
      place.rotation.y = box.turn ?? 0;
      place.scale.set(...box.size);
      place.updateMatrix();
      mesh.current!.setMatrixAt(i, place.matrix);
      mesh.current!.setColorAt(i, color.set(box.color ?? "#ffffff"));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [boxes]);
  return <instancedMesh key={boxes.length} ref={mesh} args={[undefined, undefined, boxes.length]} castShadow={shadow} receiveShadow><boxGeometry />{children}</instancedMesh>;
}

const CARTONS = ["#b98d5b", "#c49a69", "#ad8352"];

function Furniture({ textures, places }: { textures: RoomTextures; places: RackPlace[] }) {
  const { wood, cases, drawers, handles, cardboard, stock } = useMemo(() => {
    const on = (make: (place: RackPlace, top: number, i: number) => Box[]) => places.flatMap((place, i) => make(place, RACK.bottom + place.height, i).map((box) => ({
      ...box, at: [box.at[0] + place.x, box.at[1], box.at[2] + RACK.z] as Box["at"],
    })));
    const fours = [[-1, 0], [1, 0], [-1, 1], [1, 1]];
    return {
      wood: on((place, top) => [
        { size: [RACK.width, place.height + 0.2, 0.03], at: [0, place.middle + 0.1, 0.34] },
        ...[-1, 1].map((side): Box => ({ size: [0.035, top + 0.22, 0.44], at: [side * (RACK.width / 2 - 0.0175), (top + 0.22) / 2, 0.14] })),
        ...Array.from({ length: place.rows + 1 }, (_, i): Box => ({ size: [RACK.width - 0.07, 0.024, 0.4], at: [0, RACK.bottom + i * CELL.height, 0.13] })),
      ]),
      cases: on(() => [{ size: [RACK.width - 0.07, 0.68, 0.36], at: [0, 0.34, 0.14] }]),
      // Drawers below, as in a dispensary
      drawers: on(() => fours.map(([side, row]): Box => ({ size: [0.555, 0.295, 0.03], at: [side * 0.285, 0.2 + row * 0.31, -0.07] }))),
      handles: on(() => fours.map(([side, row]): Box => ({ size: [0.16, 0.014, 0.022], at: [side * 0.285, 0.27 + row * 0.31, -0.095] }))),
      // Cartons of the store on top
      cardboard: on((_, top, i) => [[-0.33, 0.3, 0.22], [0.04, 0.36, 0.28], [0.4, 0.26, 0.18]].map(([x, width, height], n): Box => ({
        size: [width, height, 0.28], at: [x, top + 0.22 + height / 2, 0.14], turn: (n - 1) * 0.07 + (i - 2) * 0.025, color: CARTONS[(i + n) % 3],
      }))),
      // The next pack behind each one
      stock: places.flatMap((place) => place.spots.map(({ medicine, at }, i): Box => ({
        size: [PACK.width * SCALE, PACK.height * SCALE, PACK.depth * SCALE], at: [at.x - 0.012, at.y, at.z + 0.25], turn: ((i % 3) - 1) * 0.05, color: medicine.color,
      }))),
    };
  }, [places]);
  return (
    <>
      <Boxes boxes={wood}><meshStandardMaterial map={textures.plank} roughnessMap={textures.topRough} roughness={0.9} /></Boxes>
      <Boxes boxes={cases}><meshStandardMaterial color="#d9dcd6" roughness={0.6} /></Boxes>
      <Boxes boxes={drawers}><meshPhysicalMaterial color="#eceee9" roughness={0.45} clearcoat={0.3} /></Boxes>
      <Boxes boxes={handles}><meshStandardMaterial color="#9aa5ac" metalness={0.9} roughness={0.3} /></Boxes>
      <Boxes boxes={cardboard}><meshStandardMaterial roughness={0.95} /></Boxes>
      <Boxes boxes={stock}><meshStandardMaterial roughness={0.6} /></Boxes>
    </>
  );
}

/** The racks of the dispensary, one for each kind of medicine */
/** The racks come with the patient's visit. Their packs are made a few at a time, so that the picture does not stop. */
export function Racks({ places, names, textures, ...props }: RacksProps) {
  const [made, setMade] = useState(0);
  const count = places.reduce((sum, place) => sum + place.spots.length, 0);
  useFrame(() => { if (made < count) setMade(made + 2); });
  let before = 0;
  return (
    <>
      {places.length > 0 && <Furniture textures={textures} places={places} />}
      {places.map((place) => {
        const shown = Math.max(0, made - before);
        before += place.spots.length;
        return <Rack key={place.name} place={place} name={names[place.name]} shown={shown} {...props} />;
      })}
    </>
  );
}
