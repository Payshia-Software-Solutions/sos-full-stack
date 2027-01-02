"use client";

import type { Language } from "@/lib/digital-pharmacy-text";
import { recordings } from "@/lib/digital-pharmacy-voice";
import { useCallback, useEffect, useRef, useState } from "react";

let context: AudioContext | null = null;

/** Phones allow sound only after a tap. Call this in the tap that starts the visit. */
export function unlockSound() {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    // No sound on this device: the game goes on without it
  }
}

/** Recordings that came before the first tap, when there was no sound yet to read them */
const early = new Map<string, Promise<ArrayBuffer>>();
/** Brings the recordings of these lines, so that the first words do not come late */
export const bringVoice = (speaker: "male" | "female" | "student", lines: string[]) => lines.flatMap((text) => recordings(speaker, [text]) ?? []).forEach((file) => {
  if (early.has(file) || loaded.has(file)) return;
  const data = fetch(file).then((response) => { if (!response.ok) throw new Error(`${file}: ${response.status}`); return response.arrayBuffer(); });
  data.catch(() => early.delete(file));
  early.set(file, data);
});

const loaded = new Map<string, Promise<AudioBuffer>>();
const load = (audio: AudioContext, file: string) => {
  let buffer = loaded.get(file);
  if (!buffer) {
    const before = early.get(file);
    // Reading the data uses it up
    early.delete(file);
    buffer = (before ?? fetch(file).then((response) => {
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      return response.arrayBuffer();
    })).then((data) => audio.decodeAudioData(data));
    // A failed download is tried again the next time
    buffer.catch(() => loaded.delete(file));
    loaded.set(file, buffer);
  }
  return buffer;
};

/** One thing that is said: by the patient, or by the student in reply */
export interface Line { who: "patient" | "student"; text: string }

/**
 * Says the lines one after the other: from a recording if there is one, otherwise with a voice of the browser.
 * Without sound it still tells who talks and how long, so the mouth can move and the words can be shown.
 */
export function useVoice(gender: "male" | "female", language: Language, muted: boolean) {
  const [line, setLine] = useState<Line | null>(null);
  const turn = useRef(0);
  const playing = useRef<{ volume: GainNode; source: AudioBufferSourceNode } | null>(null);
  const quiet = useRef(muted);
  quiet.current = muted;

  const stop = useCallback(() => {
    turn.current += 1;
    window.speechSynthesis?.cancel();
    playing.current?.source.stop();
    playing.current = null;
    setLine(null);
  }, []);

  const say = useCallback(async (...lines: Line[]) => {
    stop();
    const mine = turn.current;
    const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
    const audio = context;
    const all = lines.filter((one) => one.text).map((one) => {
      const files = recordings(one.who === "student" ? "student" : gender, [one.text]);
      return { one, sound: files && audio ? load(audio, files[0]).catch(() => null) : null };
    });
    for (const { one, sound } of all) {
      const buffer = await sound;
      if (mine !== turn.current) return;
      if (buffer && audio) {
        const volume = audio.createGain();
        volume.gain.value = quiet.current ? 0 : 1;
        volume.connect(audio.destination);
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(volume);
        source.start();
        playing.current = { volume, source };
        setLine(one);
        await wait(buffer.duration * 1000);
      } else {
        setLine(one);
        const voices = quiet.current ? [] : window.speechSynthesis?.getVoices().filter((voice) => voice.lang.startsWith(language)) ?? [];
        // An English voice cannot read Sinhala. Without a Sinhala voice the student reads the words on the screen.
        if (!quiet.current && window.speechSynthesis && (language !== "si" || voices.length)) {
          const speech = new SpeechSynthesisUtterance(one.text);
          speech.voice = voices.find((voice) => voice.lang === "en-IN") ?? voices[0] ?? null;
          speech.lang = speech.voice?.lang ?? "en-GB";
          speech.pitch = one.who === "student" ? 1 : gender === "female" ? 1.2 : 0.8;
          window.speechSynthesis.speak(speech);
        }
        await wait(800 + one.text.length * 60);
      }
      if (mine !== turn.current) return;
      setLine(null);
      await wait(300);
      if (mine !== turn.current) return;
    }
  }, [gender, language, stop]);

  useEffect(() => {
    if (muted) window.speechSynthesis?.cancel();
    if (playing.current) playing.current.volume.gain.value = muted ? 0 : 1;
  }, [muted]);
  useEffect(() => stop, [stop]);

  return { say, line };
}

/** One short tone. Nothing without sound. */
export function beep(pitch: number, seconds = 0.09) {
  const audio = context;
  if (!audio) return;
  const tone = audio.createOscillator(), volume = audio.createGain();
  tone.type = "square";
  tone.frequency.value = pitch;
  volume.gain.setValueAtTime(0.05, audio.currentTime);
  volume.gain.setValueAtTime(0.0001, audio.currentTime + seconds);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + seconds + 0.02);
}

/** The bell of the door */
export function ringBell() {
  const audio = context;
  if (!audio) return;
  [1318, 1047].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.22;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.12, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.7);
  });
}
