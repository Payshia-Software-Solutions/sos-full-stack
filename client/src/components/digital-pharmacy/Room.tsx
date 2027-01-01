"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { fitText, useDrawing } from "./drawing";

type Three = [number, number, number];
const FILES = ["floor", "floor-normal", "wood", "wood-normal", "ceiling", "wall-normal", "street", "floor-rough", "wood-rough"].map((name) => `/digital-pharmacy/${name}.jpg`);

const Block = ({ size, position, children }: { size: Three; position: Three; children: React.ReactNode }) => (
  <mesh position={position} castShadow receiveShadow><boxGeometry args={size} />{children}</mesh>
);

/** The same picture in another size. Each copy shares the picture itself. */
const tiled = (texture: THREE.Texture, x: number, y: number, isColor = false) => {
  const copy = texture.clone();
  copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
  copy.repeat.set(x, y);
  copy.anisotropy = 8;
  if (isColor) copy.colorSpace = THREE.SRGBColorSpace;
  copy.needsUpdate = true;
  return copy;
};

export function useRoomTextures() {
  const [floor, floorNormal, wood, woodNormal, ceiling, wallNormal, street, floorRough, woodRough] = useLoader(THREE.TextureLoader, FILES);
  const made = useMemo(() => {
    const view = tiled(street, 1, 1, true);
    view.wrapS = view.wrapT = THREE.ClampToEdgeWrapping;
    return {
      floor: tiled(floor, 4, 5, true), floorNormal: tiled(floorNormal, 4, 5), floorRough: tiled(floorRough, 4, 5),
      top: tiled(wood, 5, 0.85, true), topNormal: tiled(woodNormal, 5, 0.85), topRough: tiled(woodRough, 5, 0.85),
      plank: tiled(wood, 1, 0.3, true), ceiling: tiled(ceiling, 4, 5, true), wall: tiled(wallNormal, 5, 2), street: view,
    };
  }, [floor, floorNormal, wood, woodNormal, ceiling, wallNormal, street, floorRough, woodRough]);
  useEffect(() => () => Object.values(made).forEach((texture) => texture.dispose()), [made]);
  return made;
}
export type RoomTextures = ReturnType<typeof useRoomTextures>;

/** A model that stands in the room more than once */
function Model({ file, places }: { file: string; places: { position: Three; turn?: number; scale?: number }[] }) {
  const { scene } = useLoader(GLTFLoader, `/digital-pharmacy/${file}.glb`);
  const copies = useMemo(() => places.map(() => {
    const copy = scene.clone();
    copy.traverse((part) => { part.castShadow = true; part.receiveShadow = true; });
    return copy;
  }), [scene, places]);
  return <>{copies.map((copy, i) => <primitive key={i} object={copy} position={places[i].position} rotation={[0, places[i].turn ?? 0, 0]} scale={places[i].scale ?? 1} />)}</>;
}

const CHAIRS: { position: Three; turn?: number }[] = [
  { position: [1.1, 0, -4.35], turn: 0.06 }, { position: [1.78, 0, -4.38], turn: -0.04 }, { position: [2.46, 0, -4.33], turn: -0.1 },
];
const PLANTS: { position: Three; scale: number }[] = [{ position: [-1.18, 1, -0.2], scale: 1.15 }, { position: [-3.5, 0, -4.5], scale: 2.6 }];

/** A glass cabinet full of goods, seen from the counter. The goods are drawn in one go for each kind. */
function Cabinet({ position, turn }: { position: Three; turn: number }) {
  const boxes = useRef<THREE.InstancedMesh>(null);
  const bottles = useRef<THREE.InstancedMesh>(null);
  const label = useDrawing(256, 128, "goods", (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#c9d3dc";
    c.fillRect(0, 0, 256, 26);
    c.fillStyle = "#33414d";
    c.fillRect(18, 46, 150, 20);
    c.fillStyle = "#93a1ad";
    c.fillRect(18, 78, 110, 9);
    c.fillRect(18, 96, 80, 9);
  });
  useEffect(() => {
    const colors = ["#e8f0f7", "#f7d9d3", "#d5ead9", "#fff0c9", "#d8e2f5", "#f3d6e6", "#ffffff", "#cfe8ea"];
    const place = new THREE.Object3D();
    const color = new THREE.Color();
    // The same mix each time, without a random number
    const mix = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    let box = 0, bottle = 0;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 15; i++) {
        const n = row * 15 + i, height = 0.13 + mix(n) * 0.13;
        const isBottle = mix(n + 300) < 0.3;
        const target = (isBottle ? bottles : boxes).current!;
        place.position.set(-0.98 + i * 0.14, 0.34 + row * 0.38 + height / 2, 0.02 + mix(n + 50) * 0.06);
        place.rotation.y = (mix(n + 90) - 0.5) * 0.12;
        place.scale.set(isBottle ? 1 : 0.8 + mix(n + 20) * 0.4, height, 1);
        place.updateMatrix();
        const at = isBottle ? bottle++ : box++;
        target.setMatrixAt(at, place.matrix);
        target.setColorAt(at, color.set(colors[Math.floor(mix(n + 7) * colors.length)]));
      }
    }
    for (const [mesh, count] of [[boxes.current!, box], [bottles.current!, bottle]] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);
  const white = <meshStandardMaterial color="#f4f5f3" roughness={0.45} />;
  return (
    <group position={position} rotation={[0, turn, 0]}>
      <Block size={[2.2, 2.25, 0.03]} position={[0, 1.13, -0.16]}>{white}</Block>
      <Block size={[2.24, 0.28, 0.4]} position={[0, 0.14, 0]}><meshStandardMaterial color="#1f6f62" roughness={0.5} /></Block>
      {[-1.1, 1.1].map((x) => <Block key={x} size={[0.03, 2.25, 0.36]} position={[x, 1.13, 0]}>{white}</Block>)}
      {[0, 1, 2, 3, 4, 5].map((i) => <Block key={i} size={[2.2, 0.02, 0.34]} position={[0, 0.33 + i * 0.38, 0]}>{white}</Block>)}
      <instancedMesh ref={boxes} args={[undefined, undefined, 75]} castShadow>
        <boxGeometry args={[0.11, 1, 0.07]} />
        <meshStandardMaterial map={label} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={bottles} args={[undefined, undefined, 75]} castShadow>
        <cylinderGeometry args={[0.035, 0.04, 1, 14]} />
        <meshStandardMaterial map={label} roughness={0.3} />
      </instancedMesh>
      <mesh position={[0, 1.27, 0.19]}>
        <planeGeometry args={[2.18, 1.96]} />
        <meshPhysicalMaterial color="#000000" transparent depthWrite={false} blending={THREE.AdditiveBlending} roughness={0.02} />
      </mesh>
    </group>
  );
}

function Poster({ position, color, title, lines }: { position: Three; color: string; title: string; lines: string[] }) {
  const print = useDrawing(360, 512, title, (c) => {
    c.fillStyle = "#fbfaf5";
    c.fillRect(0, 0, 360, 512);
    c.fillStyle = color;
    c.fillRect(0, 0, 360, 210);
    c.fillStyle = "#ffffff";
    c.fillRect(160, 50, 40, 110);
    c.fillRect(125, 85, 110, 40);
    c.fillStyle = color;
    fitText(c, title, 24, 272, 312, 40);
    c.fillStyle = "#334155";
    lines.forEach((line, i) => fitText(c, line, 24, 330 + i * 46, 312, 26, 400));
  });
  return (
    <mesh position={position}>
      <planeGeometry args={[0.42, 0.6]} />
      <meshStandardMaterial map={print} roughness={0.5} />
    </mesh>
  );
}

export function Room({ textures, door }: { textures: RoomTextures; door: { current: number } }) {
  const leaf = useRef<THREE.Group>(null);
  useFrame(() => { if (leaf.current) leaf.current.rotation.y = door.current * 1.45; });

  const sign = useDrawing(1024, 220, "sign", (c) => {
    c.fillStyle = "#0f5a4e";
    c.fillRect(0, 0, 1024, 220);
    c.fillStyle = "#ffffff";
    c.fillRect(48, 90, 110, 38);
    c.fillRect(84, 54, 38, 110);
    fitText(c, "ඩිජිටල් ෆාමසිය", 205, 100, 780, 74);
    fitText(c, "DIGITAL PHARMACY", 205, 180, 780, 56);
  });

  const wall = (shade = "#d3dcd2") => <meshStandardMaterial color={shade} normalMap={textures.wall} normalScale={new THREE.Vector2(0.25, 0.25)} roughness={0.95} />;
  const frame = <meshStandardMaterial color="#e9ecea" roughness={0.35} metalness={0.5} />;
  // Clear glass is only what it mirrors, added over what is behind it
  const glass = <meshPhysicalMaterial color="#000000" transparent depthWrite={false} blending={THREE.AdditiveBlending} roughness={0.02} side={THREE.DoubleSide} />;
  const cupboard = <meshPhysicalMaterial color="#eceee9" roughness={0.45} clearcoat={0.3} clearcoatRoughness={0.2} />;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[8, 10]} />
        <meshStandardMaterial color="#cfcac0" map={textures.floor} normalMap={textures.floorNormal} roughnessMap={textures.floorRough} roughness={0.8} />
      </mesh>
      <mesh position={[0, 3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8, 10]} />
        <meshStandardMaterial map={textures.ceiling} roughness={0.95} />
      </mesh>
      {[[-1.4, -2.6], [1.4, -2.6], [-1.4, 0.6], [1.4, 0.6], [0, 3]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 2.985, z]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.1, 0.55]} />
          <meshBasicMaterial color={[9, 8.7, 8]} />
        </mesh>
      ))}
      {([[[0, 1.5, 5], Math.PI, 8], [[-4, 1.5, 0], Math.PI / 2, 10], [[4, 1.5, 0], -Math.PI / 2, 10]] as [Three, number, number][]).map(([position, turn, width]) => (
        <mesh key={position.join()} position={position} rotation={[0, turn, 0]} receiveShadow><planeGeometry args={[width, 3]} />{wall()}</mesh>
      ))}

      {/* The front wall, with a door and a wide window to the street */}
      {([[1.15, 3, -3.425, 1.5], [1.1, 0.8, -2.3, 2.6], [0.4, 3, -1.55, 1.5], [4.7, 0.85, 1, 0.425], [4.7, 0.55, 1, 2.725], [0.65, 3, 3.675, 1.5]] as const).map(([width, height, x, y]) => (
        <Block key={x + y} size={[width, height, 0.14]} position={[x, y, -5]}>{wall("#c9d6cb")}</Block>
      ))}
      <mesh position={[1, 1.65, -5]}><planeGeometry args={[4.7, 1.6]} />{glass}</mesh>
      {[-1.33, 0.23, 1.8, 3.33].map((x) => <Block key={x} size={[0.05, 1.6, 0.09]} position={[x, 1.65, -4.98]}>{frame}</Block>)}
      {[0.87, 2.43].map((y) => <Block key={y} size={[4.7, 0.05, 0.12]} position={[1, y, -4.98]}>{frame}</Block>)}
      <group ref={leaf} position={[-2.83, 0, -5]}>
        {[0.03, 1.03].map((x) => <Block key={x} size={[0.06, 2.18, 0.05]} position={[x, 1.1, 0]}>{frame}</Block>)}
        {[0.06, 2.16].map((y) => <Block key={y} size={[1.06, 0.1, 0.05]} position={[0.53, y, 0]}>{frame}</Block>)}
        <mesh position={[0.53, 1.1, 0]}><planeGeometry args={[0.95, 2.05]} />{glass}</mesh>
        <Block size={[0.025, 0.5, 0.05]} position={[0.95, 1.1, 0.06]}><meshStandardMaterial color="#aeb8bf" metalness={0.9} roughness={0.25} /></Block>
      </group>

      <mesh position={[1, 2.74, -4.91]}>
        <planeGeometry args={[2.2, 0.47]} />
        <meshStandardMaterial map={sign} emissiveMap={sign} emissive="#ffffff" emissiveIntensity={0.35} roughness={0.4} />
      </mesh>
      <Poster position={[-3.42, 1.7, -4.92]} color="#1d6fa5" title="අසාත්මිකතා?" lines={["බෙහෙත් ගන්න කලින්", "ෆාමසිස්ට්ට කියන්න", "Tell us your allergies"]} />
      <Model file="plastic_monobloc_chair_01" places={CHAIRS} />
      <Model file="potted_plant_04" places={PLANTS} />
      <Cabinet position={[-3.78, 0, -2.5]} turn={Math.PI / 2} />
      <Cabinet position={[3.78, 0, -2.2]} turn={-Math.PI / 2} />

      {/* Counter */}
      <Block size={[4.6, 0.95, 0.6]} position={[0, 0.475, 0]}>{cupboard}</Block>
      <Block size={[4.75, 0.045, 0.78]} position={[0, 0.977, 0]}><meshPhysicalMaterial map={textures.top} normalMap={textures.topNormal} roughnessMap={textures.topRough} roughness={0.9} clearcoat={0.45} clearcoatRoughness={0.18} /></Block>
      {[-1.5, -0.5, 0.5, 1.5].map((x) => (
        <group key={x}>
          <Block size={[0.95, 0.76, 0.02]} position={[x, 0.5, 0.31]}>{cupboard}</Block>
          <Block size={[0.2, 0.015, 0.03]} position={[x, 0.8, 0.33]}><meshStandardMaterial color="#9aa5ac" metalness={0.9} roughness={0.3} /></Block>
        </group>
      ))}

      {/* Mortar and pestle */}
      <group position={[-0.88, 1, -0.2]}>
        <mesh castShadow receiveShadow>
          <latheGeometry args={[[[0, 0], [0.065, 0], [0.07, 0.012], [0.05, 0.03], [0.085, 0.08], [0.1, 0.14], [0.092, 0.142], [0.075, 0.085], [0.03, 0.045], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 40]} />
          <meshPhysicalMaterial color="#f6f4ee" roughness={0.18} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0.045, 0.13, 0]} rotation={[0, 0, -0.65]} castShadow>
          <capsuleGeometry args={[0.016, 0.18, 8, 16]} />
          <meshPhysicalMaterial color="#f6f4ee" roughness={0.18} clearcoat={0.6} />
        </mesh>
      </group>
    </group>
  );
}
