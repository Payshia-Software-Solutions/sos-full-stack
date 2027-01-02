import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** Draws on a canvas and uses it as the surface of a mesh. The key says all that the drawing depends on. */
export const useDrawing = (width: number, height: number, key: string, draw: (c: CanvasRenderingContext2D) => void, /** Less than 1 for a drawing that is never seen from near */ size = 1) => {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * size);
    canvas.height = Math.round(height * size);
    const c = canvas.getContext("2d")!;
    c.scale(canvas.width / width, canvas.height / height);
    draw(c);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 8;
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, key, size]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
};

export const fitText = (c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, weight = 700) => {
  let px = size;
  do c.font = `${weight} ${px}px Arial, "Noto Sans Sinhala", "Iskoola Pota", "Nirmala UI", sans-serif`;
  while (c.measureText(text).width > width && --px > 12);
  c.fillText(text, x, y);
};
