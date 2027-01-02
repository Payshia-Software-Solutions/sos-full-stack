"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { useDrawing } from "./drawing";
import type { Quality } from "./Look";
import { Optional } from "./ShopFront";

const FOLDER = "/digital-pharmacy/";
/**
 * The houses over the road are one picture, drawn once from detailed models in the light of a real sky, as seen
 * from the counter: 40 degrees to each side, 20 up and down. On this plane, and from there, all has its right size.
 */
const EYE = { y: 1.62, z: 1.45 };
const PICTURE_Z = -17;
const away = EYE.z - PICTURE_Z;
const PICTURE: [number, number] = [2 * away * Math.tan((40 * Math.PI) / 180), 2 * away * Math.tan((20 * Math.PI) / 180)];

type Kind = "tuk" | "bus" | "van" | "car";
/** Traffic keeps left, as in Sri Lanka: the lane at the shop goes to the left. */
const LANES = [
  { z: -7.35, towards: -1, speed: 4.6, start: 27 },
  { z: -10.7, towards: 1, speed: 5.4, start: 22 },
] as const;
/** A lane starts again after this many metres, out of sight */
const LOOP = 62;
/** The ones a slow device still shows come first */
const TRAFFIC: { kind: Kind; blue?: boolean; lane: 0 | 1; at: number }[] = [
  { kind: "tuk", lane: 0, at: 0 },
  { kind: "bus", lane: 1, at: 0 },
  { kind: "car", lane: 0, at: 22 },
  { kind: "tuk", blue: true, lane: 1, at: 17 },
  { kind: "van", lane: 0, at: 42 },
  { kind: "car", lane: 1, at: 33 },
  { kind: "tuk", blue: true, lane: 0, at: 52 },
  { kind: "tuk", lane: 1, at: 46 },
];
const COUNT: Record<Quality, number> = { 0: 2, 1: 5, 2: 8 };
export const trafficFiles = (quality: Quality) => TRAFFIC.slice(0, COUNT[quality]).map(({ kind }) => `${kind}.glb`);

function Vehicle({ kind, blue, lane, at, still, light, shade }: (typeof TRAFFIC)[number] & { still: boolean; light: THREE.Texture; shade: THREE.Texture }) {
  const { scene } = useLoader(GLTFLoader, `${FOLDER}${kind}.glb`);
  const bluePaint = useLoader(THREE.TextureLoader, `${FOLDER}tuk-blue.jpg`);
  const { body, wheels, surfaces } = useMemo(() => {
    const body = scene.clone();
    const wheels: THREE.Mesh[] = [];
    const surfaces = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    body.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      const from = mesh.material as THREE.MeshStandardMaterial;
      if (!surfaces.has(from)) {
        const own = from.clone();
        // The light of the street, out of the same panorama as its picture
        own.envMap = light;
        own.envMapIntensity = 1.5;
        if (blue && from.name === "body") {
          own.map = bluePaint.clone();
          own.map.flipY = false;
          own.map.colorSpace = THREE.SRGBColorSpace;
          own.map.needsUpdate = true;
        }
        surfaces.set(from, own);
      }
      mesh.material = surfaces.get(from)!;
      if (mesh.name.startsWith("wheel")) wheels.push(mesh);
    });
    return { body, wheels, surfaces: [...surfaces.values()] };
  }, [scene, bluePaint, light, blue]);
  useEffect(() => () => surfaces.forEach((surface) => surface.dispose()), [surfaces]);

  const group = useRef<THREE.Group>(null);
  const { z, towards, speed, start } = LANES[lane];
  const length = { tuk: 2.6, bus: 6.6, van: 4.6, car: 3.9 }[kind];
  useFrame(({ clock }) => {
    if (!group.current) return;
    const gone = (still ? 0 : clock.elapsedTime * speed) + start + at;
    const x = ((gone % LOOP) - LOOP / 2) * towards;
    group.current.position.x = x;
    group.current.visible = Math.abs(x) < 14;
    // The body moves a little on its springs
    if (!still) body.rotation.x = Math.sin(gone * 1.9) * 0.006;
    for (const wheel of wheels) wheel.rotation.z = -gone / wheel.position.y;
  });
  return (
    <group ref={group} position={[0, 0, z]} rotation={[0, towards > 0 ? 0 : Math.PI, 0]}>
      <primitive object={body} />
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[length * 1.12, 2.3]} />
        <meshBasicMaterial map={shade} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

function Traffic({ quality, still }: { quality: Quality; still: boolean }) {
  const light = useLoader(RGBELoader, `${FOLDER}street.hdr`);
  light.mapping = THREE.EquirectangularReflectionMapping;
  const shade = useDrawing(128, 64, "shade", (c) => {
    c.scale(1, 0.5);
    const soft = c.createRadialGradient(64, 64, 22, 64, 64, 64);
    soft.addColorStop(0, "rgba(0,0,0,0.8)");
    soft.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = soft;
    c.fillRect(0, 0, 128, 128);
  });
  return <group name="traffic">{TRAFFIC.slice(0, COUNT[quality]).map((one, i) => <Vehicle key={i} {...one} still={still} light={light} shade={shade} />)}</group>;
}

/** The street in front of the shop: the houses, and traffic that drives through it */
export function Street({ picture, quality, still }: { picture: THREE.Texture; quality: Quality; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const ahead = useRef(new THREE.Vector3());
  useFrame(({ camera }) => { if (group.current) group.current.visible = camera.getWorldDirection(ahead.current).z < 0.6; });
  return (
    <group ref={group}>
      <mesh position={[0, EYE.y, PICTURE_Z]}>
        <planeGeometry args={PICTURE} />
        {/* Day is much brighter than the shop */}
        <meshBasicMaterial map={picture} color={[2.3, 2.25, 2.15]} />
      </mesh>
      <Optional><Traffic quality={quality} still={still} /></Optional>
    </group>
  );
}
