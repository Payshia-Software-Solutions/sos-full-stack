"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Graphics } from "./graphics";
import { forgetFiles, reading } from "./loading";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Light and reflections from a plain lit room, until the real room is there to be captured */
export function PlainLight() {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const maker = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = maker.fromScene(room, 0.04);
    scene.environment = target.texture;
    return () => {
      if (scene.environment === target.texture) scene.environment = null;
      target.dispose();
      room.dispose();
      maker.dispose();
    };
  }, [gl, scene]);
  return null;
}

/**
 * Captures the finished room once, and lights every surface with it. So metal, glass and
 * glaze show this very room, and the walls, floor and street give their colour to what is near.
 */
export function RoomLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const before = scene.environment;
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const camera = new THREE.CubeCamera(0.1, 30, cube);
    camera.position.set(0, 1.55, -0.9);
    camera.update(gl, scene);
    const maker = new THREE.PMREMGenerator(gl);
    const target = maker.fromCubemap(cube.texture);
    cube.dispose();
    maker.dispose();
    scene.environment = target.texture;
    scene.environmentIntensity = 0.8;
    return () => {
      scene.environment = before;
      target.dispose();
    };
  }, [gl, scene]);
  return null;
}

const FLOOR_SHADER = {
  name: "PolishedFloor",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vPlace;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying vec3 vPlace;
    void main() {
      vec2 at = vUv.xy / vUv.w;
      vec3 sum = vec3(0.0);
      // A tile is not a mirror: the picture is soft, more so up and down
      for (int i = -2; i <= 2; i++) for (int j = -3; j <= 3; j++)
        sum += min(textureLod(tDiffuse, at + vec2(float(i) * 0.0022, float(j) * 0.0042), 1.5).rgb, vec3(4.0));
      float facing = abs(normalize(cameraPosition - vPlace).y);
      float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
      gl_FragColor = vec4(sum / 35.0, clamp(fresnel * 1.5, 0.0, 0.6));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** The shine of the tiles: the room upside down in the floor */
export function FloorReflection() {
  const fresh = useRef(true);
  const count = useRef(0);
  const mirror = useMemo(() => {
    const made = new Reflector(new THREE.PlaneGeometry(8, 10), { textureWidth: 640, textureHeight: 360, multisample: 0, shader: FLOOR_SHADER });
    const texture = made.getRenderTarget().texture;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    (made.material as THREE.ShaderMaterial).transparent = true;
    (made.material as THREE.ShaderMaterial).depthWrite = false;
    // Other passes draw the scene again in the same frame. One reflection is enough for all.
    const draw = made.onBeforeRender;
    made.onBeforeRender = (...args) => {
      if (!fresh.current) return;
      fresh.current = false;
      // Nobody sees the traffic in the floor
      const traffic = args[1].getObjectByName("traffic");
      if (traffic) traffic.visible = false;
      draw.apply(made, args);
      if (traffic) traffic.visible = true;
    };
    return made;
  }, []);
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose(); }, [mirror]);
  // Every other frame is enough for a picture this soft
  useFrame(() => { fresh.current = count.current++ % 2 === 0; });
  return <primitive object={mirror} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} />;
}

/** The colours of the finished picture, as a film is graded */
const GRADE = {
  name: "Grade",
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Contrast: an S curve that leaves black, middle and white where they are
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
      // Cool shadows, warm lights
      c += vec3(-0.010, 0.002, 0.014) * (1.0 - smoothstep(0.0, 0.45, light));
      c *= mix(vec3(1.0), vec3(1.025, 1.005, 0.965), smoothstep(0.45, 1.0, light));
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.1);
      // Darker corners, and a little grain, which also hides steps in smooth walls
      vec2 off = vUv - 0.5;
      c *= 1.0 - 0.3 * smoothstep(0.18, 0.75, dot(off, off) * 1.6);
      float grain = fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(c + grain * 0.014, 1.0);
    }`,
};

/** Draws the picture: soft shade in corners, glow round the lamps, tone mapping and colour grading. */
export function Picture({ rich }: { rich: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((state) => state.viewport.dpr);
  const made = useMemo(() => {
    const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: rich ? 4 : 2 }));
    const grade = new ShaderPass(GRADE);
    composer.addPass(new RenderPass(scene, camera));
    if (rich) {
      const shade = new GTAOPass(scene, camera, 1, 1);
      shade.updateGtaoMaterial({ radius: 0.28, distanceExponent: 1.4, thickness: 0.6, scale: 1.1, samples: 12 });
      shade.blendIntensity = 0.85;
      // The shade is soft, so half the size is enough for it, at a quarter of the work
      const resize = shade.setSize.bind(shade);
      shade.setSize = (width, height) => resize(Math.ceil(width / 2), Math.ceil(height / 2));
      composer.addPass(shade);
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.5, 1.1));
    }
    composer.addPass(new OutputPass());
    composer.addPass(grade);
    return { composer, grade };
  }, [gl, scene, camera, rich]);
  useEffect(() => () => {
    made.composer.passes.forEach((pass) => pass.dispose());
    made.composer.dispose();
  }, [made]);
  useLayoutEffect(() => {
    made.composer.setPixelRatio(dpr);
    made.composer.setSize(size.width, size.height);
  }, [made, size, dpr]);
  // The passes draw the scene more than once in a frame, and the shadows are the same each time
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    return () => { gl.shadowMap.autoUpdate = true; };
  }, [gl]);
  const count = useRef(0);
  // A priority above 0 hands the drawing over from fiber to this
  useFrame(({ clock }, delta) => {
    made.grade.uniforms.time.value = Math.floor(clock.elapsedTime * 12) % 60;
    // People stand nearly still, so without the other effects every other frame is enough
    gl.shadowMap.needsUpdate = rich || count.current++ % 2 === 0;
    made.composer.render(delta);
  }, 1);
  return null;
}

/**
 * For slow graphics cards: the same surfaces without what costs the most for each pixel,
 * which are the second layer of varnish, the shine of cloth and the fine bumps.
 */
export function PlainSurfaces({ settled }: { /** Everything is there, so a look now and then is enough */ settled: boolean }) {
  const scene = useThree((state) => state.scene);
  const changed = useRef(new Map<THREE.MeshPhysicalMaterial, { clearcoat?: number; sheen?: number; normalMap: THREE.Texture | null }>());
  const wait = useRef(0);
  // New things come into the room now and then, so it looks again every second
  useFrame((_, delta) => {
    wait.current -= delta;
    if (wait.current > 0) return;
    wait.current = settled ? 1 : 0;
    scene.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const one of [mesh.material].flat()) {
        const surface = one as THREE.MeshPhysicalMaterial;
        if (!surface.isMeshStandardMaterial || changed.current.has(surface)) continue;
        changed.current.set(surface, { clearcoat: surface.clearcoat, sheen: surface.sheen, normalMap: surface.normalMap });
        if (surface.isMeshPhysicalMaterial) surface.clearcoat = surface.sheen = 0;
        surface.normalMap = null;
        surface.needsUpdate = true;
      }
    });
  });
  useEffect(() => {
    const all = changed.current;
    return () => {
      all.forEach((was, surface) => {
        if (surface.isMeshPhysicalMaterial) Object.assign(surface, { clearcoat: was.clearcoat, sheen: was.sheen });
        surface.normalMap = was.normalMap;
        surface.needsUpdate = true;
      });
      all.clear();
    };
  }, []);
  return null;
}

/** 2: everything. 1: without the floor mirror, corner shade and glow. 0: no effects, no shadows, plain surfaces. */
export type Quality = 0 | 1 | 2;
const LEVEL: Record<Exclude<Graphics, "auto">, Quality> = { low: 0, medium: 1, high: 2 };

/** Pixels of the picture for one pixel of the page: the least, the first and the most. */
const SHARPNESS: Record<Quality, { least: number; first: number; most: number }> = {
  0: { least: 0.6, first: 1, most: 1.5 },
  1: { least: 0.8, first: 1.25, most: 1.5 },
  2: { least: 1, first: 1.5, most: 1.5 },
};
const startLevel = (graphics: Graphics): Quality => (graphics !== "auto" ? LEVEL[graphics] : window.matchMedia("(pointer: coarse)").matches ? 0 : 2);

/**
 * How fine the picture is. When frames are late it first gets fewer pixels, and only then loses effects.
 * With time to spare it gets sharper again, but never back to a sharpness that was too slow before.
 */
export function useQuality(graphics: Graphics) {
  const begin = (level: Quality) => {
    const own = window.devicePixelRatio;
    return { level, sharpness: Math.min(own, SHARPNESS[level].first), most: Math.min(own, SHARPNESS[level].most) };
  };
  const [now, setNow] = useState(() => begin(startLevel(graphics)));
  const chosen = useRef(graphics);
  useEffect(() => {
    if (chosen.current === graphics) return;
    chosen.current = graphics;
    setNow(begin(startLevel(graphics)));
  }, [graphics]);
  const onPace = useCallback((pace: "slow" | "fast") => setNow((was) => {
    const { least } = SHARPNESS[was.level];
    if (pace === "fast") return was.sharpness < was.most ? { ...was, sharpness: Math.min(was.most, was.sharpness * 1.15) } : was;
    if (was.sharpness > least) {
      const sharpness = Math.max(least, was.sharpness * 0.82);
      return { ...was, sharpness, most: Math.max(sharpness, was.sharpness * 0.95) };
    }
    return graphics === "auto" && was.level > 0 ? begin((was.level - 1) as Quality) : was;
  }), [graphics]);
  return { quality: now.level, sharpness: now.sharpness, onPace };
}

/**
 * Behind the loading screen: waits until every model is read, and then draws everything once, also what is
 * hidden or out of sight. So the graphics card has it all, and nothing stops the game later.
 */
export function WarmUp({ onProgress, onDone }: { onProgress: (part: number) => void; onDone: () => void }) {
  const now = useRef({ calm: 0, time: 0, done: false, hidden: [] as THREE.Object3D[], culled: [] as THREE.Object3D[] });
  useFrame(({ scene }, delta) => {
    const state = now.current;
    if (state.done) return;
    state.time += delta;
    if (state.hidden.length || state.culled.length) {
      state.hidden.forEach((part) => { part.visible = false; });
      state.culled.forEach((part) => { part.frustumCulled = true; });
      state.hidden = [];
      state.culled = [];
    }
    // One model can ask for the next, so it has to be calm for some frames. A file that never comes does not keep the door shut.
    state.calm = reading.now && state.time < 20 ? 0 : state.calm + 1;
    onProgress(Math.min(1, state.calm / 10));
    if (state.calm === 6) {
      scene.traverse((part) => {
        // Another number of lights would need other shaders
        if (!part.visible && !(part as THREE.Light).isLight) state.hidden.push(part);
        if ((part as THREE.Mesh).isMesh && part.frustumCulled) state.culled.push(part);
      });
      state.hidden.forEach((part) => { part.visible = true; });
      state.culled.forEach((part) => { part.frustumCulled = false; });
    }
    if (state.calm < 10) return;
    state.done = true;
    forgetFiles();
    onDone();
  });
  return null;
}

/** Counts the frames once the room is there, and tells when the device is too slow or has time to spare */
export function Pace({ onPace, onFrames }: { onPace: (pace: "slow" | "fast") => void; onFrames: (perSecond: number) => void }) {
  const seen = useRef({ frames: 0, time: 0, slow: 0, fast: 0, warm: 0 });
  useFrame((_, delta) => {
    const now = seen.current;
    // A long gap is a hidden tab, or the building of the shaders
    if (delta > 1.5) return;
    now.frames += 1;
    now.time += delta;
    if (now.time < 1) return;
    const rate = now.frames / now.time;
    now.frames = now.time = 0;
    onFrames(Math.round(rate));
    // The first seconds do not count, as the room is still being sent to the graphics card
    if (now.warm < 2) {
      now.warm += 1;
      return;
    }
    now.slow = rate < 30 ? now.slow + 1 : 0;
    now.fast = rate > 55 ? now.fast + 1 : 0;
    // One slow second, such as when the racks are made, is no reason
    if (now.slow === 2 || now.fast === 4) {
      onPace(now.slow ? "slow" : "fast");
      Object.assign(now, { slow: 0, fast: 0, warm: 1 });
    }
  });
  return null;
}
