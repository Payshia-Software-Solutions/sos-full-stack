import { useCallback, useState } from "react";

/** What the student chooses. Auto: what the device can do. */
export type Graphics = "auto" | "low" | "medium" | "high";
export const GRAPHICS: Graphics[] = ["auto", "low", "medium", "high"];
const GRAPHICS_KEY = "digital_pharmacy_graphics";

export function useGraphics() {
  const [graphics, setGraphics] = useState<Graphics>(() => {
    const saved = localStorage.getItem(GRAPHICS_KEY) as Graphics;
    return GRAPHICS.includes(saved) ? saved : "auto";
  });
  const choose = useCallback((next: Graphics) => {
    localStorage.setItem(GRAPHICS_KEY, next);
    setGraphics(next);
  }, []);
  return [graphics, choose] as const;
}
