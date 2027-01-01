"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Method, Session } from "@/lib/digital-pharmacy";
import { TEXT, medicineName, type Language } from "@/lib/digital-pharmacy-text";
import { fitText, useDrawing } from "./drawing";

type Three = [number, number, number];
const Block = ({ size, position, children }: { size: Three; position: Three; children: React.ReactNode }) => (
  <mesh position={position} castShadow receiveShadow><boxGeometry args={size} />{children}</mesh>
);

/** Where the till and the card machine stand on the counter */
const TILL = { at: [1, 1, -0.14] as Three, turn: -0.28 };
const MACHINE = { at: [0.72, 1.072, 0.2] as Three, tilt: -Math.PI / 2 + 0.34 };
/** A flat thing to look at: its middle, the way it faces, and its size */
export interface Face { at: THREE.Vector3; out: THREE.Vector3; width: number; height: number }
const facing = (matrix: THREE.Matrix4, width: number, height: number): Face => ({ at: new THREE.Vector3().setFromMatrixPosition(matrix), out: new THREE.Vector3(0, 0, 1).transformDirection(matrix), width, height });
export const SCREEN_FACE = facing(
  new THREE.Matrix4().makeRotationY(TILL.turn).setPosition(...TILL.at).multiply(new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, 0.33, -0.05)), 0.43, 0.3,
);
export const MACHINE_FACE = facing(new THREE.Matrix4().makeRotationX(MACHINE.tilt).setPosition(...MACHINE.at), 0.15, 0.27);

/** What the student does at the till now, and what the screen has to show of it */
export interface TillState {
  /** Scanned, but still without a quantity */
  scanning: number | null;
  quantity: string;
  /** The patient has said how the payment is made, so it can be chosen */
  choosing: boolean;
  /** The money is in the drawer */
  received: boolean;
  /** What is typed on the card machine */
  amount: string;
}

const W = 1024, H = 682;
const PAY = { top: 520, height: 130 };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];

function Screen({ session, state, language, onMethod }: { session: Session | null; state: TillState; language: Language; onMethod: (method: Method) => void }) {
  const t = TEXT[language];
  const step = session?.step;
  const till = step === "bill" || step === "pay" || step === "change" || step === "card" || step === "done";
  const rows = till ? session!.items.filter((item) => item.scanned || item.id === state.scanning) : [];
  const total = rows.reduce((sum, { scanned, medicine }) => sum + (scanned && medicine ? medicine.quantity * medicine.unit_price : 0), 0);
  const choosing = step === "pay" && state.choosing;
  const key = `${language}|${step}|${rows.map((row) => `${row.id}${row.scanned}`)}|${JSON.stringify(state)}`;
  const picture = useDrawing(W, H, key, (c) => {
    const right = (text: string, x: number, y: number, size: number, weight = 700) => {
      c.textAlign = "right";
      c.font = `${weight} ${size}px Arial, sans-serif`;
      c.fillText(text, x, y);
      c.textAlign = "left";
    };
    c.fillStyle = "#f1f5f4";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#17594f";
    c.fillRect(0, 0, W, 78);
    c.fillStyle = "#ffffff";
    fitText(c, "POS", 30, 54, 120, 42);
    fitText(c, t.title, 140, 52, 520, 32, 400);
    if (session) right(session.date, W - 30, 52, 28, 400);
    c.fillStyle = "#dbe6e3";
    c.fillRect(0, 78, W, 52);
    c.fillStyle = "#3f5d57";
    fitText(c, t.pos.items, 30, 114, 400, 28);
    right("QTY", 620, 114, 28);
    right("PRICE", 800, 114, 28);
    right("LKR", W - 30, 114, 28);
    const gap = Math.min(76, 290 / Math.max(1, rows.length));
    rows.forEach(({ id, scanned, medicine }, i) => {
      if (!medicine) return;
      const y = 130 + i * gap;
      const now = id === state.scanning && !scanned;
      c.fillStyle = now ? "#fef3c7" : i % 2 ? "#e9f0ee" : "#ffffff";
      c.fillRect(0, y, W, gap);
      c.fillStyle = "#111827";
      const base = y + gap / 2 + 13;
      fitText(c, medicineName(medicine), 30, base, 440, 36);
      if (now) {
        c.strokeStyle = "#d97706";
        c.lineWidth = 4;
        c.strokeRect(500, y + 8, 128, gap - 16);
      }
      right(now ? state.quantity || "?" : String(medicine.quantity), 614, base, 36);
      right(String(medicine.unit_price), 800, base, 34, 400);
      right(now ? "–" : String(medicine.quantity * medicine.unit_price), W - 30, base, 36);
    });
    if (!rows.length) {
      c.fillStyle = "#64807a";
      fitText(c, t.pos.empty, 30, 210, 900, 40, 400);
    }
    c.fillStyle = "#0c1715";
    c.fillRect(0, 424, W, 84);
    c.fillStyle = "#ffffff";
    fitText(c, t.pos.total, 30, 482, 420, 46);
    c.fillStyle = "#4ade80";
    right(`LKR ${total}`, W - 30, 486, 58);
    if (choosing) {
      ([["cash", "#15803d"], ["card", "#1d4ed8"]] as const).forEach(([method, color], i) => {
        c.fillStyle = color;
        c.fillRect(30 + i * 492, PAY.top, 472, PAY.height);
        c.fillStyle = "#ffffff";
        fitText(c, t[method], 70 + i * 492, PAY.top + 84, 390, 58);
      });
      return;
    }
    const bill = session?.bill;
    c.fillStyle = "#1f2937";
    if (step === "done") {
      c.fillStyle = "#15803d";
      c.fillRect(30, PAY.top, W - 60, PAY.height);
      c.fillStyle = "#ffffff";
      fitText(c, `✓  ${t.pos.paid}`, 70, PAY.top + 86, 800, 62);
    } else if (step === "change" && state.received && bill) {
      fitText(c, t.pos.received, 30, 566, 500, 36, 400);
      right(`LKR ${bill.cash}`, W - 30, 568, 42);
      c.fillStyle = "#b45309";
      fitText(c, t.balance, 30, 638, 500, 46);
      right(`LKR ${bill.cash - bill.total}`, W - 30, 640, 56);
    } else if (step === "pay") fitText(c, t.pos.howPay, 30, 600, W - 60, 42, 400);
    else if (step === "card") fitText(c, t.pos.machine, 30, 600, W - 60, 42, 400);
  });
  const method = (event: ThreeEvent<MouseEvent | PointerEvent>): Method | null => {
    const y = event.uv ? (1 - event.uv.y) * H : 0;
    return choosing && event.uv && y > PAY.top && y < PAY.top + PAY.height ? (event.uv.x < 0.5 ? "cash" : "card") : null;
  };
  return (
    <mesh
      position={[0, 0, 0.0135]}
      onClick={(event) => { const chosen = method(event); if (chosen) { event.stopPropagation(); onMethod(chosen); } }}
      onPointerMove={(event) => { if (choosing) document.body.style.cursor = method(event) ? "pointer" : ""; }} onPointerOut={() => { document.body.style.cursor = ""; }}
    >
      <planeGeometry args={[0.395, 0.263]} /><meshBasicMaterial map={picture} toneMapped={false} />
    </mesh>
  );
}

function CardMachine({ step, state, language, onKey }: { step?: string; state: TillState; language: Language; onKey: (key: string) => void }) {
  const t = TEXT[language];
  const on = step === "card", done = step === "done" && !!state.amount;
  const face = useDrawing(480, 864, `${language}|${on}|${done}|${state.amount}`, (c) => {
    c.fillStyle = "#23282e";
    c.fillRect(0, 0, 480, 864);
    c.fillStyle = done ? "#15803d" : on ? "#dbeafe" : "#64748b";
    c.fillRect(36, 40, 408, 230);
    c.fillStyle = done ? "#ffffff" : "#0f172a";
    fitText(c, done ? `✓ ${t.pos.approved}` : t.pos.amount, 60, 104, 360, 42);
    if (on || done) {
      c.textAlign = "right";
      c.font = "700 84px Arial, sans-serif";
      c.fillText(state.amount || "0", 420, 224);
      c.textAlign = "left";
      c.font = "700 34px Arial, sans-serif";
      c.fillText("LKR", 60, 222);
    }
    KEYS.forEach((name, i) => {
      c.fillStyle = name === "OK" ? "#16a34a" : name === "C" ? "#d97706" : "#e5e7eb";
      c.beginPath();
      c.roundRect(40 + (i % 3) * 138, 306 + Math.floor(i / 3) * 134, 124, 116, 18);
      c.fill();
      c.fillStyle = name === "OK" || name === "C" ? "#ffffff" : "#111827";
      c.textAlign = "center";
      c.font = "700 58px Arial, sans-serif";
      c.fillText(name, 102 + (i % 3) * 138, 384 + Math.floor(i / 3) * 134);
      c.textAlign = "left";
    });
  });
  const press = (event: ThreeEvent<MouseEvent>) => {
    if (!on || !event.uv) return;
    event.stopPropagation();
    const row = Math.floor(((1 - event.uv.y) * 864 - 306) / 134), column = Math.min(2, Math.max(0, Math.floor((event.uv.x * 480 - 34) / 138)));
    if (row >= 0 && row < 4) onKey(KEYS[row * 3 + column]);
  };
  return (
    <>
    <Block size={[0.11, 0.05, 0.13]} position={[MACHINE.at[0], 1.025, MACHINE.at[2] - 0.02]}><meshStandardMaterial color="#1b1f24" roughness={0.6} /></Block>
    <group position={MACHINE.at} rotation={[MACHINE.tilt, 0, 0]}>
      <Block size={[0.15, 0.27, 0.04]} position={[0, 0, -0.021]}><meshPhysicalMaterial color="#23282e" roughness={0.4} clearcoat={0.4} /></Block>
      <mesh onClick={press} onPointerOver={() => { if (on) document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
        <planeGeometry args={[0.144, 0.259]} /><meshBasicMaterial map={face} toneMapped={false} />
      </mesh>
      {/* The patient's card, in the slot at the near end */}
      {(on || done) && <Block size={[0.085, 0.05, 0.002]} position={[0, -0.15, -0.02]}><meshPhysicalMaterial color="#1e3a8a" roughness={0.3} clearcoat={0.8} /></Block>}
    </group>
    </>
  );
}

/** A barcode scanner. It points along -z, and its handle goes down. */
export function Scanner({ beam }: { beam?: React.Ref<THREE.Mesh> }) {
  const shell = <meshPhysicalMaterial color="#2b3036" roughness={0.45} clearcoat={0.35} />;
  return (
    <group scale={0.72}>
      <mesh position={[0, 0.012, -0.045]} castShadow><boxGeometry args={[0.052, 0.036, 0.13]} />{shell}</mesh>
      <mesh position={[0, 0.012, -0.113]}><boxGeometry args={[0.064, 0.044, 0.018]} /><meshStandardMaterial color="#d9a441" roughness={0.5} /></mesh>
      <mesh position={[0, 0.012, -0.1225]}><planeGeometry args={[0.052, 0.028]} /><meshBasicMaterial color="#7f1d1d" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, -0.05, 0.004]} rotation={[0.22, 0, 0]} castShadow><capsuleGeometry args={[0.017, 0.08, 8, 16]} />{shell}</mesh>
      {beam && (
        // The light fan, from the window of the scanner to the barcode
        <mesh ref={beam} visible={false} position={[0, 0.012, -0.222]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.09, 0.2]} /><meshBasicMaterial color={[3, 0.12, 0.1]} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

const NOTES = ["#1f7a4d", "#7c3aed", "#ea7317", "#2563eb", "#be123c"];

export function Till({ session, state, language, still, onMethod, onKey }: { session: Session | null; state: TillState; language: Language; still: boolean; onMethod: (method: Method) => void; onKey: (key: string) => void }) {
  const drawer = useRef<THREE.Group>(null);
  const slip = useRef<THREE.Mesh>(null);
  const step = session?.step;
  const open = step === "change" && state.received;
  const printed = step === "done" || open;
  // The screen shows a pack when the light has read it, and not before
  const [seen, setSeen] = useState(state.scanning);
  useEffect(() => {
    const timer = window.setTimeout(() => setSeen(state.scanning), state.scanning && !still ? READS_AFTER : 0);
    return () => window.clearTimeout(timer);
  }, [state.scanning, still]);
  useFrame((_, delta) => {
    const rate = still ? 1000 : 6;
    if (drawer.current) drawer.current.position.z = THREE.MathUtils.damp(drawer.current.position.z, open ? 0.24 : 0, rate, delta);
    if (slip.current) slip.current.scale.y = THREE.MathUtils.damp(slip.current.scale.y, printed ? 1.5 : 0.35, still ? 1000 : 2, delta);
  });
  const dark = <meshStandardMaterial color="#22272d" roughness={0.45} />;
  return (
    <>
      <group position={TILL.at} rotation={[0, TILL.turn, 0]}>
        {/* The drawer slides out of an open box */}
        <Block size={[0.44, 0.012, 0.4]} position={[0, 0.094, 0]}>{dark}</Block>
        {[-0.214, 0.214].map((x) => <Block key={x} size={[0.012, 0.09, 0.4]} position={[x, 0.045, 0]}>{dark}</Block>)}
        <Block size={[0.42, 0.09, 0.012]} position={[0, 0.045, -0.194]}>{dark}</Block>
        <group ref={drawer}>
          <Block size={[0.41, 0.008, 0.36]} position={[0, 0.012, 0.01]}><meshStandardMaterial color="#14181c" roughness={0.6} /></Block>
          <Block size={[0.414, 0.08, 0.012]} position={[0, 0.045, 0.196]}><meshStandardMaterial color="#3a424a" roughness={0.4} /></Block>
          {NOTES.map((color, i) => (
            <group key={color} position={[(i - 2) * 0.078, 0.03, 0.05]}>
              <Block size={[0.066, 0.02 + (i % 3) * 0.006, 0.14]} position={[0, 0, 0.04]}><meshStandardMaterial color={color} roughness={0.85} /></Block>
              {i < 4 && <Block size={[0.004, 0.05, 0.3]} position={[0.039, 0, 0]}>{dark}</Block>}
            </group>
          ))}
        </group>
        <Block size={[0.06, 0.16, 0.05]} position={[0, 0.17, -0.09]}>{dark}</Block>
        <group position={[0, 0.33, -0.05]} rotation={[-0.25, 0, 0]}>
          <Block size={[0.42, 0.29, 0.025]} position={[0, 0, 0]}><meshStandardMaterial color="#15181c" roughness={0.3} /></Block>
          <Screen session={session} state={{ ...state, scanning: state.scanning === seen ? seen : null }} language={language} onMethod={onMethod} />
        </group>
        <group position={[0.36, 0, 0]}>
          <Block size={[0.16, 0.13, 0.2]} position={[0, 0.065, 0]}><meshStandardMaterial color="#2c3238" roughness={0.4} /></Block>
          <group position={[0, 0.125, -0.02]}>
            <mesh ref={slip} scale={[1, 0.35, 1]} castShadow><boxGeometry args={[0.09, 0.2, 0.002]} /><meshStandardMaterial color="#ffffff" roughness={0.9} /></mesh>
          </group>
        </group>
      </group>
      <CardMachine step={step} state={state} language={language} onKey={onKey} />
      {/* The scanner lies beside the till when it is not in the hand */}
      {step !== "bill" && <group position={[0.63, 1.014, -0.14]} rotation={[0, 0.5, Math.PI / 2]}><Scanner /></group>}
    </>
  );
}

/** Milliseconds from the tap until the light is on the barcode */
export const READS_AFTER = 480;
