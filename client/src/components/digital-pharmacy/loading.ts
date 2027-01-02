"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import type { Quality } from "./Look";
import { guestFiles } from "./ShopFront";
import { trafficFiles } from "./Street";

/** Kilobytes of each file, for the bar on the loading screen. A wrong size only makes the bar a little uneven. */
const SIZES: Record<string, number> = {
  "floor.jpg": 272, "floor-normal.jpg": 21, "floor-rough.jpg": 40, "wood.jpg": 128, "wood-normal.jpg": 5, "wood-rough.jpg": 59, "ceiling.jpg": 11, "wall-normal.jpg": 35, "street.jpg": 379,
  "street.hdr": 128, "tuk-blue.jpg": 131, "hand.glb": 121, "pharmacist.glb": 2550, "ceiling_fan.glb": 647, "wall_clock.glb": 306, "plastic_monobloc_chair_01.glb": 343, "potted_plant_04.glb": 471,
};
const ROOM = Object.keys(SIZES);
const size = (file: string) => SIZES[file] ?? 1500;

/** Is a 3D model or a picture still being read? Kept here, because three tells it only once. */
export const reading = { now: false };
THREE.DefaultLoadingManager.onStart = () => { reading.now = true; };
THREE.DefaultLoadingManager.onLoad = () => { reading.now = false; };
let onRead: ((file: string) => void) | null = null;
THREE.DefaultLoadingManager.onProgress = (url) => onRead?.(url.split("/").pop()!);
/** Of the whole time, so much is for bringing the files, and the rest for reading them */
const BRINGING = 0.65;

const fetched = new Map<string, { done: Promise<void>; /** Everybody who waits for it */ tell: Set<(part: number) => void> }>();

/** Puts one file where the loaders of three look first. A file that fails is left to those loaders. */
const bring = (file: string, onPart: (part: number) => void) => {
  let coming = fetched.get(file);
  if (!coming) {
    const tell = new Set<(part: number) => void>();
    const url = `/digital-pharmacy/${file}`;
    const bytes = async () => {
      const response = await fetch(url);
      if (!response.ok || !response.body) throw new Error(`${file}: ${response.status}`);
      const reader = response.body.getReader();
      const parts: BlobPart[] = [];
      let count = 0;
      for (let next = await reader.read(); !next.done; next = await reader.read()) {
        parts.push(next.value);
        count += next.value.length;
        tell.forEach((one) => one(Math.min(0.98, count / 1024 / size(file))));
      }
      return new Blob(parts);
    };
    const done = bytes().catch(bytes).then(async (blob) => {
      if (!file.endsWith(".jpg")) return THREE.Cache.add(url, await blob.arrayBuffer());
      const picture = new Image();
      picture.src = URL.createObjectURL(blob);
      await picture.decode().finally(() => URL.revokeObjectURL(picture.src));
      THREE.Cache.add(url, picture);
    }).catch(() => { fetched.delete(file); });
    coming = { done, tell };
    fetched.set(file, coming);
  }
  coming.tell.add(onPart);
  return coming.done.then(() => onPart(1));
};

/** Brings all files of the pharmacy at the same time, and tells how far it is, also while they are read: from 0 to 1. True when all are here. */
export function useFiles(quality: Quality, patient: string, onProgress: (part: number) => void) {
  const [here, setHere] = useState(false);
  // Another quality that is chosen later brings its own files
  const [files] = useState(() => [...new Set([...ROOM, `${patient}.glb`, ...guestFiles(quality, patient), ...trafficFiles(quality)])]);
  useEffect(() => {
    let wanted = true;
    const parts = new Map<string, number>();
    const read = new Set<string>();
    const all = files.reduce((sum, file) => sum + size(file), 0);
    onRead = (file) => {
      if (files.includes(file)) read.add(file);
      onProgress(BRINGING + (read.size / files.length) * (1 - BRINGING));
    };
    THREE.Cache.enabled = true;
    void Promise.all(files.map((file) => bring(file, (part) => {
      if (!wanted) return;
      parts.set(file, Math.max(part, parts.get(file) ?? 0));
      onProgress(files.reduce((sum, one) => sum + size(one) * (parts.get(one) ?? 0), 0) / all * BRINGING);
    }))).then(() => { if (wanted) setHere(true); });
    return () => { wanted = false; onRead = null; };
  }, [files, onProgress]);
  return here;
}

/** The files are read now, and their bytes are no longer needed */
export const forgetFiles = () => {
  THREE.Cache.clear();
  THREE.Cache.enabled = false;
};
