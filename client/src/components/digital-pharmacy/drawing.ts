import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** Draws on a canvas and uses it as the surface of a mesh. The key says all that the drawing depends on. */
export const useDrawing = (width: number, height: number, key: string, draw: (c: CanvasRenderingContext2D) => void) => {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d")!);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 8;
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, key]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
};

export const fitText = (c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, weight = 700) => {
  let px = size;
  do c.font = `${weight} ${px}px Arial, "Noto Sans Sinhala", "Iskoola Pota", "Nirmala UI", sans-serif`;
  while (c.measureText(text).width > width && --px > 12);
  c.fillText(text, x, y);
};
