import * as THREE from "three";
import type { Mood } from "./Patient";

type Part = "aa" | "oh" | "ee" | "smile" | "frown" | "blink";
export type FaceState = Record<Part, number>;
export const newFace = (): FaceState => ({ aa: 0, oh: 0, ee: 0, smile: 0, frown: 0, blink: 0 });

/** The face of a person: the mouth goes from sound to sound while talking */
export const moveFace = (meshes: THREE.Mesh[], now: FaceState, { time, delta, talking, mood }: { time: number; delta: number; talking: boolean; mood: Mood }) => {
  const beat = time * 7;
  const open = talking ? 0.35 + 0.35 * Math.sin(beat * 1.7) * Math.sin(beat * 0.43) : 0;
  const face: FaceState = {
    aa: talking ? Math.max(0, open + 0.25 * Math.sin(beat)) : 0,
    oh: talking ? Math.max(0, 0.45 * Math.sin(beat * 0.61 + 1)) : 0,
    ee: talking ? Math.max(0, 0.4 * Math.sin(beat * 0.83 + 3)) : 0,
    smile: mood === "happy" ? 0.55 : mood === "calm" ? 0.08 : 0,
    frown: mood === "upset" ? 0.75 : 0,
    blink: time % 3.9 < 0.13 ? 1 : 0,
  };
  const parts = Object.keys(face) as Part[];
  for (const part of parts) now[part] = THREE.MathUtils.damp(now[part], face[part], part === "blink" ? 40 : 14, delta);
  for (const mesh of meshes) for (const part of parts) mesh.morphTargetInfluences![mesh.morphTargetDictionary![part]] = now[part];
};
