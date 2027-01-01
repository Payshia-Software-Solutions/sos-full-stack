import { fitText } from "./drawing";

/** Colours near those of the Sri Lankan notes and coins. They are play money, not pictures of real notes. */
export const MONEY_COLORS: Record<number, string> = { 5000: "#b8862b", 1000: "#2f7d4f", 500: "#7c4d9e", 100: "#d9732b", 50: "#2f6fb0", 20: "#a8324a", 10: "#8d949c", 5: "#b58a3a", 2: "#9aa1a8", 1: "#a87545" };

export const drawNote = (c: CanvasRenderingContext2D, value: number) => {
  c.fillStyle = MONEY_COLORS[value] ?? "#2f7d4f";
  c.fillRect(0, 0, 512, 256);
  c.globalAlpha = 0.18;
  c.fillStyle = "#ffffff";
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.arc(390, 128, 120 - i * 13, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.strokeStyle = "#ffffff";
  c.lineWidth = 5;
  c.strokeRect(14, 14, 484, 228);
  c.fillStyle = "#ffffff";
  fitText(c, String(value), 36, 120, 240, 92);
  fitText(c, "රුපියල්  RUPEES", 36, 214, 260, 34);
};
