type Rocket = { x: number; y: number; top: number; speed: number; color: string; wait: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; fade: number; size: number; color: string };

const PER_BURST = 44;

/** Rockets go up from `from` at these heights and moments, and burst. Returns how to stop. The canvas is empty at the end. */
export function startFireworks(canvas: HTMLCanvasElement, rockets: { x: number; from: number; to: number; after: number }[], colors: string[]) {
  const ctx = canvas.getContext("2d")!;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const { clientWidth: width, clientHeight: height } = canvas;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);

  let rising: Rocket[] = rockets.map(({ x, from, to, after }, index) => ({ x, y: from, top: to, speed: (from - to) / 0.45, color: colors[index % colors.length], wait: after }));
  let sparks: Spark[] = [];
  let last = performance.now();
  let frame = 0;

  const burst = ({ x, y, color }: Rocket) => {
    const other = colors[(colors.indexOf(color) + 1) % colors.length];
    for (let i = 0; i < PER_BURST; i++) {
      const angle = (i / PER_BURST) * Math.PI * 2;
      // Two rings
      const speed = (i % 2 ? 150 : 85) * (0.85 + Math.random() * 0.3);
      sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, fade: 0.75 + Math.random() * 0.35, size: i % 2 ? 2 : 1.6, color: i % 2 ? color : other });
    }
  };

  const draw = (now: number) => {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    rising = rising.filter((rocket) => {
      rocket.wait -= seconds;
      if (rocket.wait > 0) return true;
      rocket.y -= rocket.speed * seconds;
      if (rocket.y <= rocket.top) {
        burst(rocket);
        return false;
      }
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = rocket.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rocket.x, rocket.y);
      ctx.lineTo(rocket.x, rocket.y + 14);
      ctx.stroke();
      return true;
    });
    const slower = Math.exp(-2.4 * seconds);
    sparks = sparks.filter((spark) => {
      spark.life -= spark.fade * seconds;
      if (spark.life <= 0) return false;
      spark.vx *= slower;
      spark.vy = spark.vy * slower + 70 * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      ctx.globalAlpha = Math.min(1, spark.life * 1.6);
      ctx.strokeStyle = spark.color;
      ctx.lineWidth = spark.size;
      ctx.beginPath();
      ctx.moveTo(spark.x, spark.y);
      ctx.lineTo(spark.x - spark.vx * 0.05, spark.y - spark.vy * 0.05);
      ctx.stroke();
      return true;
    });
    if (rising.length || sparks.length) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, width, height);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
