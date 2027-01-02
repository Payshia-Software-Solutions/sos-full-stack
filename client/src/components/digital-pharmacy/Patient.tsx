"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useDrawing } from "./drawing";
import { moveFace, newFace } from "./face";
import { drawNote } from "./money";

export type Mood = "calm" | "happy" | "upset";
/** What the patient holds out over the counter */
export type Offer = "prescription" | "cash" | "card" | null;

/** Along the pavement, through the door, to the counter */
const WAY = [new THREE.Vector3(-4, 0, -5.9), new THREE.Vector3(-2.3, 0, -5.9), new THREE.Vector3(-2.3, 0, -4.3), new THREE.Vector3(0, 0, -0.85)];
/** The walks were recorded at these speeds, so the feet do not slide */
const SPEED = { male: 1.01, female: 1.22 };
/** Seconds at the counter after the visit is over */
const STAYS = 1.7;
/** The same when the time was over: turns up the wrist, reads the watch, says so, and then goes */
const STAYS_LOST = 6;
/** From when to when the eyes are on the watch, in seconds */
const WATCH = { from: 1.2, to: 3.6 };

interface PatientProps {
  gender: "male" | "female";
  /** The name of the 3D model. Empty: the usual one for the gender. */
  look: string;
  /** At the counter, or on the way out */
  inside: boolean;
  offers: Offer;
  /** The money that is held out, in rupees */
  cash: number;
  /** The picture is seen with the eyes of the patient */
  seesSelf: boolean;
  lost: boolean;
  hurries: boolean;
  mood: Mood;
  talking: boolean;
  still: boolean;
  /** How far the door is open, 0 to 1 */
  door: { current: number };
  onArrive: () => void;
  onTake: () => void;
  takeButton: React.RefObject<HTMLButtonElement>;
}

const UP = new THREE.Vector3(0, 1, 0);

const turnInWorld = (() => {
  const parent = new THREE.Quaternion(), turn = new THREE.Quaternion();
  /** Turns a bone about an axis of the world, on top of what the animation does */
  return (bone: THREE.Object3D, axis: THREE.Vector3, angle: number) => {
    bone.parent!.getWorldQuaternion(parent);
    turn.setFromAxisAngle(axis, angle).premultiply(parent.clone().invert()).multiply(parent);
    bone.quaternion.premultiply(turn);
    bone.updateWorldMatrix(false, true);
  };
})();

/** The patient: walks in from the street, stands at the counter, talks, and walks out again. */
export function Patient({ gender, look, inside: wanted, offers, cash, seesSelf, lost, hurries, mood, talking, still, door, onArrive, onTake, takeButton }: PatientProps) {
  const { scene, animations } = useLoader(GLTFLoader, `/digital-pharmacy/${look || gender}.glb`);
  const body = useRef<THREE.Group>(null);
  const sheet = useRef<THREE.Group>(null);
  const watch = useRef<THREE.Group>(null);
  const state = useRef({ next: 0, arrived: false, waited: 0, hold: 0, watch: 0, hurried: 0, button: { x: -999, y: -999 }, face: newFace() });

  const { mixer, actions, faces, arm, forearm, hand, left } = useMemo(() => {
    const mixer = new THREE.AnimationMixer(scene);
    const actions = Object.fromEntries(["walk", "idle", "talk"].map((name) => [name, mixer.clipAction(THREE.AnimationClip.findByName(animations, name))]));
    const faces: THREE.Mesh[] = [];
    scene.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // The bounds are those of the pose without animation
      mesh.frustumCulled = false;
      if (mesh.morphTargetDictionary) faces.push(mesh);
      const surface = mesh.material as THREE.MeshStandardMaterial;
      if (surface.name === "body" && !(surface instanceof THREE.MeshPhysicalMaterial)) {
        // Cloth: light catches the fibres at the edges
        mesh.material = new THREE.MeshPhysicalMaterial({ map: surface.map, normalMap: surface.normalMap, roughness: 0.9, sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color("#8d93a0") });
      }
    });
    const bone = (name: string) => scene.getObjectByName(name)!;
    return { mixer, actions, faces, arm: bone("Bip01_R_UpperArm"), forearm: bone("Bip01_R_Forearm"), hand: bone("Bip01_R_Hand"), left: { arm: bone("Bip01_L_UpperArm"), forearm: bone("Bip01_L_Forearm"), hand: bone("Bip01_L_Hand"), neck: bone("Bip01_Neck"), head: bone("Bip01_Head") } };
  }, [scene, animations]);

  const note = useDrawing(512, 256, String(cash), (c) => drawNote(c, cash));

  useEffect(() => {
    Object.values(actions).forEach((action) => action.reset().setEffectiveWeight(0).play());
    actions.idle.setEffectiveWeight(1);
    return () => { mixer.stopAllAction(); };
  }, [actions, mixer]);

  useEffect(() => { if (!offers) document.body.style.cursor = ""; }, [offers]);

  useFrame(({ clock, camera, size }, rawDelta) => {
    const group = body.current;
    if (!group) return;
    // A slow device shows fewer steps, but the patient is not later at the counter
    const delta = Math.min(rawDelta, 1);
    const time = clock.elapsedTime;
    const now = state.current;
    // Takes the medicines and the change first, and then goes
    now.waited = wanted ? 0 : now.waited + delta;
    const inside = wanted || (now.arrived && !still && now.waited < (lost ? STAYS_LOST : STAYS));

    // Where to: along the way when coming, and back the same way when leaving
    const last = WAY.length - 1;
    if (still) now.next = inside ? last : 0;
    const way = WAY[now.next].clone().sub(group.position);
    const distance = way.length();
    const end = inside ? last : 0;
    const walking = distance > 0.02 || now.next !== end;
    if (distance > 0.02) group.position.add(way.clone().normalize().multiplyScalar(still ? distance : Math.min(distance, SPEED[gender] * delta)));
    else if (now.next !== end) now.next += inside ? 1 : -1;
    if (inside && !walking && !now.arrived) {
      now.arrived = true;
      onArrive();
    }
    group.visible = (inside || walking) && !(seesSelf && now.arrived);

    const turn = walking ? Math.atan2(way.x, way.z) : 0;
    const gap = Math.atan2(Math.sin(turn - group.rotation.y), Math.cos(turn - group.rotation.y));
    group.rotation.y += gap * (1 - Math.exp(-6 * delta));

    const nearDoor = group.visible && Math.abs(group.position.z + 5.1) < 1.3 && Math.abs(group.position.x + 2.3) < 0.9;
    door.current = THREE.MathUtils.damp(door.current, nearDoor ? 1 : 0, 4, delta);

    const clip = walking ? "walk" : talking ? "talk" : "idle";
    for (const [name, action] of Object.entries(actions)) {
      action.setEffectiveWeight(THREE.MathUtils.damp(action.getEffectiveWeight(), name === clip ? 1 : 0, 6, delta));
    }
    mixer.update(delta);

    // Holds the prescription, the money or the card out over the counter
    now.hold = THREE.MathUtils.damp(now.hold, offers && !walking ? 1 : 0, 5, delta);
    if (sheet.current) sheet.current.visible = !!offers && now.hold > 0.05;
    if (now.hold > 0.01) {
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(group.quaternion);
      group.updateWorldMatrix(true, true);
      turnInWorld(arm, side, -0.45 * now.hold);
      turnInWorld(forearm, side, -0.95 * now.hold);
      if (sheet.current) {
        hand.getWorldPosition(sheet.current.position);
        sheet.current.position.add(new THREE.Vector3(0.03, 0.11, 0.11));
      }
    }

    // Turns the left wrist up and looks at the watch
    now.hurried = hurries ? now.hurried + delta : 0;
    const reads = (lost && now.waited > WATCH.from && now.waited < WATCH.to) || (hurries && now.hurried < 2.2);
    now.watch = THREE.MathUtils.damp(now.watch, reads && !walking && !still ? 1 : 0, 4.5, delta);
    if (now.watch > 0.01) {
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(group.quaternion);
      const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
      group.updateWorldMatrix(true, true);
      turnInWorld(left.arm, side, -0.55 * now.watch);
      turnInWorld(left.forearm, side, -1.35 * now.watch);
      turnInWorld(left.forearm, UP, -1.05 * now.watch);
      turnInWorld(left.neck, side, 0.3 * now.watch);
      turnInWorld(left.head, side, 0.25 * now.watch);
      turnInWorld(left.head, ahead, -0.08 * now.watch);
      turnInWorld(left.head, UP, 0.16 * now.watch);
    }
    if (watch.current) {
      // Round the wrist, with the face to the eyes
      watch.current.visible = group.visible;
      const wrist = left.hand.getWorldPosition(new THREE.Vector3()), elbow = left.forearm.getWorldPosition(new THREE.Vector3());
      const along = elbow.sub(wrist).normalize();
      const out = left.head.getWorldPosition(new THREE.Vector3()).sub(wrist).projectOnPlane(along).normalize();
      watch.current.position.copy(wrist).addScaledVector(along, 0.035);
      watch.current.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, out), along, out));
    }

    // The button is under the paper, and never out of the picture
    const button = takeButton.current;
    if (button && sheet.current) {
      const ready = now.arrived && now.hold > 0.6;
      button.style.visibility = ready ? "visible" : "hidden";
      if (ready) {
        const spot = sheet.current.position.clone().add(new THREE.Vector3(0, -0.15, 0)).project(camera);
        const x = THREE.MathUtils.clamp(((spot.x + 1) / 2) * size.width - button.offsetWidth / 2, 12, size.width - button.offsetWidth - 12);
        const y = THREE.MathUtils.clamp(((1 - spot.y) / 2) * size.height, 12, size.height - button.offsetHeight - 12);
        // It stands still while the hand only breathes, so it is easy to hit
        if (Math.hypot(x - now.button.x, y - now.button.y) > 14) {
          now.button = { x, y };
          button.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        }
      }
    }

    moveFace(faces, now.face, { time, delta, talking, mood });
  });

  return (
    <>
      <group ref={body} position={WAY[0]} visible={false}><primitive object={scene} /></group>
      <group ref={watch} visible={false}>
        <mesh castShadow><cylinderGeometry args={[0.037, 0.037, 0.022, 28, 1, true]} /><meshStandardMaterial color="#1b1d20" roughness={0.6} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0, 0.037]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.019, 0.019, 0.009, 28]} /><meshStandardMaterial color="#c9ced2" metalness={0.9} roughness={0.25} /></mesh>
        <mesh position={[0, 0, 0.0422]}><circleGeometry args={[0.016, 28]} /><meshStandardMaterial color="#f5f5f0" roughness={0.3} /></mesh>
      </group>
      <group
        ref={sheet} visible={false} rotation={[-0.35, 0, -0.08]}
        onClick={(event) => { if (!offers || !state.current.arrived) return; event.stopPropagation(); onTake(); }}
        onPointerOver={() => { if (offers) document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}
      >
        {/* A little larger than the paper, for fingers */}
        <mesh visible={false}><boxGeometry args={[0.22, 0.28, 0.02]} /></mesh>
        {offers === "cash" && <mesh position={[0, -0.03, 0]} castShadow><boxGeometry args={[0.2, 0.1, 0.001]} /><meshStandardMaterial map={note} roughness={0.85} /></mesh>}
        {offers === "card" && (
          <group position={[0, -0.03, 0]}>
            <mesh castShadow><boxGeometry args={[0.13, 0.082, 0.002]} /><meshPhysicalMaterial color="#1e3a8a" roughness={0.3} clearcoat={0.8} /></mesh>
            <mesh position={[-0.038, 0.006, 0.0012]}><planeGeometry args={[0.02, 0.016]} /><meshStandardMaterial color="#d8b65a" metalness={0.8} roughness={0.3} /></mesh>
            <mesh position={[0, -0.02, 0.0012]}><planeGeometry args={[0.1, 0.006]} /><meshBasicMaterial color="#c7d2fe" /></mesh>
          </group>
        )}
        <mesh castShadow visible={offers === "prescription" || !offers}>
          <boxGeometry args={[0.15, 0.21, 0.001]} />
          <meshStandardMaterial color="#fffdf6" roughness={0.9} />
        </mesh>
        {(offers === "prescription" || !offers) && [0.075, 0.035, 0.01, -0.015, -0.075].map((y, line) => (
          <mesh key={y} position={[line === 4 ? 0.03 : -0.01, y, 0.001]}>
            <planeGeometry args={[line === 4 ? 0.06 : 0.1, line ? 0.004 : 0.01]} />
            <meshBasicMaterial color={line ? "#64748b" : "#17594f"} />
          </mesh>
        ))}
      </group>
    </>
  );
}
