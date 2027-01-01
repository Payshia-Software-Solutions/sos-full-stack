import { useEffect, useMemo } from "react";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Medicine } from "@/lib/digital-pharmacy";
import { fitText, useDrawing } from "./drawing";

export const PACK = { width: 0.42, height: 0.28, depth: 0.14 };

/** A pack of medicine. Scale it to the size it needs. */
export function Pack({ medicine, flat }: { medicine: Medicine; /** Without a shadow: for the many packs on the racks */ flat?: boolean }) {
  const box = useMemo(() => new RoundedBoxGeometry(PACK.width, PACK.height, PACK.depth, 3, 0.012), []);
  useEffect(() => () => box.dispose(), [box]);
  const front = useDrawing(512, 342, String(medicine.id), (c) => {
    c.fillStyle = "#fdfcf8";
    c.fillRect(0, 0, 512, 342);
    c.fillStyle = medicine.color;
    c.fillRect(0, 0, 512, 54);
    c.fillRect(0, 312, 512, 30);
    c.globalAlpha = 0.14;
    c.beginPath();
    c.arc(470, 190, 130, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = "#ffffff";
    fitText(c, "Rx  PRESCRIPTION ONLY", 26, 38, 300, 24);
    c.fillStyle = "#14211f";
    fitText(c, medicine.name, 26, 138, 460, 70);
    c.fillStyle = medicine.color;
    fitText(c, medicine.strength, 26, 214, 460, 62);
    c.fillStyle = "#475569";
    fitText(c, medicine.form, 26, 278, 250, 42, 400);
    c.fillStyle = "#1e293b";
    for (let i = 0; i < 26; i++) c.fillRect(380 + i * 4, 246, (i * 7) % 3 + 1, 48);
  });
  return (
    <>
      <mesh geometry={box} castShadow={!flat} receiveShadow>
        <meshPhysicalMaterial color={medicine.color} roughness={0.5} clearcoat={0.35} clearcoatRoughness={0.25} />
      </mesh>
      <mesh position={[0, 0, PACK.depth / 2 + 0.001]}>
        <planeGeometry args={[PACK.width - 0.022, PACK.height - 0.022]} />
        <meshPhysicalMaterial map={front} roughness={0.55} clearcoat={0.35} clearcoatRoughness={0.25} />
      </mesh>
    </>
  );
}
