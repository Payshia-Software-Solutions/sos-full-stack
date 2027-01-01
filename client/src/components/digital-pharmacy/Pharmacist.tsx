"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { moveFace, newFace } from "./face";
import { RACK } from "./Racks";

/** The walk was recorded at this speed, so the feet do not slide */
const SPEED = 1.01;

/** The student as the patient sees them: in a white coat behind the counter. At a rack they stand with the back to the patient. */
export function Pharmacist({ rackX, atTill, talking, still }: { /** Where the rack is, or null at the counter */ rackX: number | null; atTill: boolean; talking: boolean; still: boolean }) {
  const { scene, animations } = useLoader(GLTFLoader, "/digital-pharmacy/pharmacist.glb");
  const body = useRef<THREE.Group>(null);
  const face = useRef(newFace());
  const { mixer, actions, faces } = useMemo(() => {
    const mixer = new THREE.AnimationMixer(scene);
    const actions = Object.fromEntries(["walk", "idle", "talk"].map((name) => [name, mixer.clipAction(THREE.AnimationClip.findByName(animations, name))]));
    const faces: THREE.Mesh[] = [];
    scene.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (mesh.morphTargetDictionary) faces.push(mesh);
    });
    return { mixer, actions, faces };
  }, [scene, animations]);
  useEffect(() => {
    Object.values(actions).forEach((action) => action.reset().setEffectiveWeight(0).play());
    actions.idle.setEffectiveWeight(1);
    return () => { mixer.stopAllAction(); };
  }, [actions, mixer]);

  useFrame(({ clock }, rawDelta) => {
    const group = body.current;
    if (!group) return;
    const delta = Math.min(rawDelta, 0.2);
    const goal = new THREE.Vector3(rackX ?? (atTill ? 0.62 : 0), 0, rackX === null ? 0.78 : RACK.z - 0.75);
    const way = goal.sub(group.position);
    const distance = way.length();
    const walking = distance > 0.03 && !still;
    if (distance > 0.001) group.position.add(way.clone().normalize().multiplyScalar(still ? distance : Math.min(distance, SPEED * delta)));
    const turn = walking ? Math.atan2(way.x, way.z) : rackX === null ? Math.PI + (atTill ? 0.35 : 0) : 0;
    const gap = Math.atan2(Math.sin(turn - group.rotation.y), Math.cos(turn - group.rotation.y));
    group.rotation.y += gap * (1 - Math.exp(-6 * delta));
    const clip = walking ? "walk" : talking ? "talk" : "idle";
    for (const [name, action] of Object.entries(actions)) action.setEffectiveWeight(THREE.MathUtils.damp(action.getEffectiveWeight(), name === clip ? 1 : 0, 6, delta));
    mixer.update(delta);
    moveFace(faces, face.current, { time: clock.elapsedTime + 1.7, delta, talking, mood: "happy" });
  });
  return <group ref={body} position={[0, 0, 0.78]} rotation={[0, Math.PI, 0]}><primitive object={scene} /></group>;
}
