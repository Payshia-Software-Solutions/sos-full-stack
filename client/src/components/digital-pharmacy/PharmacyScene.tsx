"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { fitDistance, racksOf, type Draft, type Medicine, type Method, type Session, type SessionItem, type ShelfMedicine } from "@/lib/digital-pharmacy";
import { TEXT, type Language } from "@/lib/digital-pharmacy-text";
import type { Graphics } from "./graphics";
import { Hands } from "./Hands";
import { useFiles } from "./loading";
import { FloorReflection, Pace, Picture, PlainLight, PlainSurfaces, RoomLight, WarmUp, useQuality, type Quality } from "./Look";
import { COUNTER_PACK, CoverItem, type GuideTap } from "./Cover";
import { PACK } from "./Pack";
import { Pharmacist } from "./Pharmacist";
import { RACK, Racks, rackPlaces, type RackPlace } from "./Racks";
import { Patient, type Mood, type Offer } from "./Patient";
import { Room, useRoomTextures } from "./Room";
import { Guests, Optional, ShopFront } from "./ShopFront";
import { Street } from "./Street";
import { MACHINE_FACE, SCREEN_FACE, Till, type Face, type TillState } from "./Till";

export type View = "patient" | "close" | "shelf" | "counter" | "till" | "screen" | "card";

export interface PharmacySceneProps {
  /** A new one brings a new patient to the door */
  visit: string;
  view: View;
  gender: "male" | "female";
  /** The 3D model. Empty: the usual one for the gender. */
  look: string;
  inside: boolean;
  /** What the patient holds out */
  offers: Offer;
  /** The student has the prescription */
  hasPaper: boolean;
  /** The student hands the medicines over */
  gives: boolean;
  /** How many things the student has taken from the patient */
  takes: number;
  /** The picture is what the patient sees: the student behind the counter */
  fromPatient: boolean;
  /** The student speaks */
  replying: boolean;
  /** The cover in front of the student: the one that is filled, or the one that closes now */
  focus: number | null;
  draft: Draft;
  wrong: string[];
  onGuide: (tap: GuideTap) => void;
  till: TillState;
  onScan: (item: number) => void;
  onMethod: (method: Method) => void;
  onMachineKey: (key: string) => void;
  /** The time was over: looks at the watch, and goes */
  lost: boolean;
  /** Little time is left: looks at the watch once */
  hurries: boolean;
  mood: Mood;
  talking: boolean;
  still: boolean;
  shelf: ShelfMedicine[];
  items: SessionItem[];
  session: Session | null;
  language: Language;
  /** The rack the student stands at */
  rack: string | null;
  onRack: (rack: string) => void;
  /** The medicine in the student's hand */
  held: Medicine | null;
  onPick: (medicine: Medicine) => void;
  onArrive: () => void;
  onTake: () => void;
  /** Stays at the paper in the patient's hand */
  takeButton: React.RefObject<HTMLButtonElement>;
  /** Pixels at the bottom of the picture that lie under the controls */
  covered: number;
  graphics: Graphics;
  /** Gets the frames of every second */
  onFrames: (perSecond: number) => void;
  /** How much of the loading is done, from 0 to 1 */
  onProgress: (part: number) => void;
  /** Everything is loaded and was drawn once */
  onReady: () => void;
}

/** The height of the row with the name, the score and the time, in pixels */
const TOP = 60;
/** Where a cover is filled. Its pack stands to the left of it. */
const FILLING_X = 0.14;

/** Where every medicine stands on the counter: packs that wait on the left, closed covers on the right, and at the till all in a row */
const counterSpots = (packs: SessionItem[], step: string | undefined, focus: number | null) => {
  const filling = step === "label" || focus !== null;
  const waits = packs.filter((item) => !item.labelled && item.id !== focus), closed = packs.filter((item) => item.labelled && item.id !== focus);
  const gap = Math.min(0.2, 0.6 / packs.length);
  return new Map(packs.map((item, i) => {
    const x = item.id === focus ? FILLING_X
      : !filling && !item.labelled ? (i - (packs.length - 1) / 2) * 0.3
        : !item.labelled ? -0.48 - waits.indexOf(item) * (PACK.width * COUNTER_PACK + 0.03)
          : filling ? 0.38 + closed.indexOf(item) * gap : 0.52 - (packs.length - 1 - i) * (gap + 0.02);
    return [item.id, new THREE.Vector3(x, 1, item.id === focus ? 0.1 : 0.03)];
  }));
};

/** The place from which a flat thing fills the picture */
const before = ({ at, out, width, height }: Face, free: number, aspect: number) => at.clone().addScaledVector(out, fitDistance(width * 1.04, (height * 1.04) / free, 50, aspect)).toArray();

/** Moves the eyes of the student to what the step needs */
function Eyes({ view, fromPatient, still, places, rack, covered }: { covered: number; view: View; fromPatient: boolean; still: boolean; places: RackPlace[]; rack: string | null }) {
  const look = useRef(new THREE.Vector3(0, 1.35, -1));
  const stride = useRef(0);
  const shift = useRef(0);
  /** The head turns round: to the racks, or to the other side of the counter */
  const round = useRef(false);
  const facing = fromPatient ? "patient" : view === "shelf" ? "shelf" : "street";
  useEffect(() => { round.current = true; }, [facing]);
  useFrame(({ camera, size, pointer }, delta) => {
    const aspect = size.width / size.height;
    const narrow = aspect < 1.1;
    // What is seen between the top row and the controls
    const free = THREE.MathUtils.clamp((size.height - TOP - covered - 20) / size.height, 0.3, 1);
    const cover = fitDistance(0.58, 0.35 / free, 50, aspect);
    const till = fitDistance(1.16, 0.66 / free, 50, aspect);
    const at = places.find((place) => place.name === rack);
    const [position, target] = fromPatient ? [[0, 1.62, narrow ? -1.5 : -1.15], [at ? at.x * 0.5 : 0, 0.95, RACK.z]] : ({
      patient: [[0, 1.62, narrow ? 2.1 : 1.45], [0, 1.25, -1]],
      close: [[0, 1.62, narrow ? 0.95 : 0.75], [0, 1.5, -1]],
      counter: [[0, 1.13 + cover * 0.42, 0.1 + cover * 0.907], [0, 1.13, 0.1]],
      till: [[0.66, 1.2 + till * 0.34, till * 0.94], [0.66, 1.2, 0]],
      screen: [before(SCREEN_FACE, free, aspect), SCREEN_FACE.at.toArray()],
      card: [before(MACHINE_FACE, free, aspect), MACHINE_FACE.at.toArray()],
      shelf: at
        ? [[at.x, 1.42, RACK.z - fitDistance(RACK.width + 0.08, (at.height + 0.3) / free, 50, aspect) - 0.12], [at.x, at.middle - 0.04, RACK.z]]
        : [[0, 1.55, 0.62], [0, 1.28, RACK.z]],
    } as Record<View, [number[], number[]]>)[view];
    const rate = still ? 1000 : 3.2;
    // All racks are in view from the counter, so the lens goes wide there
    const lens = camera as THREE.PerspectiveCamera;
    const all = (places.length * RACK.gap + 0.3) / 2 / ((RACK.z - 0.62) * aspect);
    const fov = view === "shelf" && !at && !fromPatient ? THREE.MathUtils.clamp((Math.atan(all) * 360) / Math.PI, 50, 82) : 50;
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = THREE.MathUtils.damp(lens.fov, fov, rate, delta);
      lens.updateProjectionMatrix();
    }
    // Moves the picture up, so its middle is in the middle of what is free
    const close = !fromPatient && ((view === "shelf" && at) || view === "counter" || view === "till" || view === "screen" || view === "card");
    shift.current = THREE.MathUtils.damp(shift.current, ((covered + 12 - TOP) / 2) * (close ? 1 : 0.35), rate, delta);
    lens.setViewOffset(size.width, size.height, 0, Math.round(shift.current), size.width, size.height);
    const from = camera.position.clone();
    // A mouse turns the head a little
    const turnX = still ? 0 : pointer.x * 0.06 * (view === "screen" || view === "card" ? 0.1 : facing === "street" ? 1 : -1);
    camera.position.set(
      THREE.MathUtils.damp(camera.position.x, position[0] + turnX, rate, delta),
      THREE.MathUtils.damp(camera.position.y, position[1], rate, delta),
      THREE.MathUtils.damp(camera.position.z, position[2], rate, delta),
    );
    // Steps: the head goes up and down a little while walking
    const speed = still ? 0 : Math.min(1, Math.hypot(camera.position.x - from.x, camera.position.z - from.z) / Math.max(delta, 0.001));
    stride.current += speed * delta * 9;
    camera.position.y += Math.sin(stride.current) * 0.006 * speed;
    // Turning to the shelf goes round over the side, and not through the floor
    look.current.set(
      THREE.MathUtils.damp(look.current.x, target[0], rate, delta),
      THREE.MathUtils.damp(look.current.y, target[1], rate, delta),
      THREE.MathUtils.damp(look.current.z, target[2], rate, delta),
    );
    const aim = look.current.clone();
    const gap = Math.abs(aim.z - camera.position.z);
    if (Math.abs(target[2] - aim.z) < 0.3) round.current = false;
    if (round.current && gap < 1) aim.x += 1 - gap;
    camera.lookAt(aim);
    // Before the hands, which follow the eyes
  }, -1);
  return null;
}

function Shop({ visit, view, fromPatient, replying, gender, look, inside, offers, hasPaper, gives, takes, lost, hurries, mood, talking, still, items, session, language, rack, onRack, held, onPick, focus, draft, wrong, onGuide, till, onScan, onMethod, onMachineKey, onArrive, onTake, takeButton, quality, places, covered }: PharmacySceneProps & { quality: Quality; places: RackPlace[] }) {
  const textures = useRoomTextures();
  const door = useRef(0);
  const packs = items.filter((item) => item.medicine);
  const spots = counterSpots(packs, session?.step, focus);
  const scans = view === "till" && session?.step === "bill" && till.scanning === null;
  return (
    <>
      <Room textures={textures} door={door} />
      <Street picture={textures.street} quality={quality} still={still} />
      <ShopFront still={still} />
      <Guests quality={quality} still={still} patient={look} />
      <Racks textures={textures} places={places} names={TEXT[language].racks} current={view === "shelf" ? rack : null} active={view === "shelf"} held={held?.id ?? null} onRack={onRack} onPick={onPick} />
      {packs.map((item) => (
        <CoverItem
          key={item.id} item={item} medicine={item.medicine!} language={language} spot={spots.get(item.id)!} still={still}
          phase={item.labelled ? "closed" : item.id === focus ? "open" : "waits"} draft={draft} wrong={item.id === focus ? wrong : []}
          scanned={till.scanning === item.id} onGuide={onGuide} onScan={scans && !item.scanned ? () => onScan(item.id) : null}
        />
      ))}
      <Till session={session} state={till} language={language} still={still} onMethod={onMethod} onKey={onMachineKey} />
      <Hands
        session={session} hasPaper={inside && hasPaper} atRack={view === "shelf" && !!rack} held={held} still={still}
        scanning={till.scanning} covered={covered} gives={gives} takes={takes} away={fromPatient || view === "screen" || view === "card"} coverSpot={(id) => spots.get(id)?.clone()}
        rackSpot={(id) => places.flatMap((place) => place.spots).find((spot) => spot.medicine.id === id)?.at.clone()}
      />
      <RoomLight />
      {fromPatient && <Optional><Pharmacist rackX={view === "shelf" && rack ? places.find((place) => place.name === rack)?.x ?? null : null} atTill={view === "till" || view === "screen" || view === "card"} talking={replying} still={still} /></Optional>}
      {/* At a rack the floor is out of sight */}
      {quality === 2 && !(view === "shelf" && rack) && <FloorReflection />}
      <Patient key={visit} gender={gender} look={look} inside={inside} offers={offers} cash={session?.bill?.cash ?? 500} seesSelf={fromPatient} lost={lost} hurries={hurries} mood={mood} talking={talking} still={still} door={door} onArrive={onArrive} onTake={onTake} takeButton={takeButton} />
    </>
  );
}

/** The files are most of the wait. The rest is for the first picture. */
const FILES_PART = 0.9;

export default function PharmacyScene(props: PharmacySceneProps) {
  const { onProgress, onReady } = props;
  const [settled, setSettled] = useState(false);
  const onFiles = useCallback((part: number) => onProgress(part * FILES_PART), [onProgress]);
  const onWarm = useCallback((part: number) => onProgress(FILES_PART + part * (1 - FILES_PART)), [onProgress]);
  const onDone = useCallback(() => { setSettled(true); onReady(); }, [onReady]);
  const { quality, sharpness, onPace } = useQuality(props.graphics);
  // This cannot change later. Without effects the edges are smoothed by the graphics card itself.
  const [smooth] = useState(quality === 0);
  const places = useMemo(() => rackPlaces(racksOf(props.shelf)), [props.shelf]);
  const here = useFiles(quality, props.look || props.gender, onFiles);
  if (!here) return null;
  return (
    <Canvas shadows dpr={sharpness} gl={{ antialias: smooth, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.85 }} camera={{ fov: 50, near: 0.05, far: 40, position: [0, 1.62, 1.8] }} aria-hidden>
      <color attach="background" args={["#dfeae4"]} />
      <PlainLight />
      {/* The lamps in the ceiling. One of them makes the shadows; the captured room adds the soft light. */}
      <directionalLight
        position={[1.3, 4.2, 1.9]} target-position={[0, 0.6, -1]} intensity={1.5} color="#fff1dc" castShadow={quality > 0}
        key={quality} shadow-mapSize={quality === 2 ? [2048, 2048] : [1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-radius={5}
        shadow-camera-left={-4.5} shadow-camera-right={4.5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-near={0.1} shadow-camera-far={12}
      />
      {quality > 0 ? (
        <>
          {/* Daylight from the street: a cool edge on hair and shoulders */}
          <directionalLight position={[-3, 2.6, -8]} intensity={1.1} color="#cfe3ff" />
          {/* The light that the wall behind the student throws back on the patient's face */}
          <directionalLight position={[-0.9, 1.9, 4]} intensity={0.75} color="#fff6ea" />
        </>
      ) : <hemisphereLight args={["#fff6ea", "#b9b2a4", 0.5]} />}
      {/* For the shelf, which faces away from the lamps above */}
      <pointLight position={[0, 2.5, 2]} intensity={4} distance={6} color="#fff1dc" />
      <Suspense fallback={null}><Shop {...props} places={places} quality={quality} /><Pace key={quality} onPace={onPace} onFrames={props.onFrames} />{quality === 0 && <PlainSurfaces settled={settled} />}{!settled && <WarmUp onProgress={onWarm} onDone={onDone} />}</Suspense>
      <Eyes view={props.view} still={props.still} places={places} rack={props.rack} fromPatient={props.fromPatient} covered={props.covered} />
      {quality > 0 && <Picture rich={quality === 2} />}
    </Canvas>
  );
}
