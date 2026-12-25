"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Sarvam's REST endpoint takes at most 30 seconds, so stop a little early. */
export const MAX_SECONDS = 28;
const MIN_MS = 600;

type Recorder = {
  state: "idle" | "starting" | "recording";
  seconds: number;
  /** Loudness from 0 to 1, so the student can see they are being heard. */
  level: number;
  start(): Promise<void>;
  stop(): void;
  cancel(): void;
};

function explain(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError") return "Ippo can't use the microphone. Allow it in your browser's site settings, or type instead.";
  if (name === "NotFoundError") return "No microphone found. Type the task instead.";
  return "The microphone didn't start. Try again, or type instead.";
}

export function useRecorder(onAudio: (audio: Blob) => void, onError: (message: string) => void): Recorder {
  const [state, setState] = useState<Recorder["state"]>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const stopRef = useRef<((keep: boolean) => void) | null>(null);
  const callbacks = useRef({ onAudio, onError });
  callbacks.current = { onAudio, onError };

  useEffect(() => () => stopRef.current?.(false), []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      callbacks.current.onError("This browser can't record here. Type the task instead.");
      return;
    }
    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
    } catch (err) {
      setState("idle");
      callbacks.current.onError(explain(err));
      return;
    }

    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    let keep = true;

    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
      setLevel(Math.min(1, rms * 6));
      const elapsed = (Date.now() - startedAt) / 1000;
      setSeconds(Math.floor(elapsed));
      if (elapsed >= MAX_SECONDS) stopRef.current?.(true);
    }, 100);

    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void audioContext.close();
      stopRef.current = null;
      setState("idle");
      setSeconds(0);
      setLevel(0);
      if (!keep) return;
      if (Date.now() - startedAt < MIN_MS || !chunks.length) {
        callbacks.current.onError("That was too short. Tap once to start, speak, then tap to finish.");
        return;
      }
      callbacks.current.onAudio(new Blob(chunks, { type: recorder.mimeType }));
    };
    stopRef.current = (k) => {
      keep = k;
      if (recorder.state !== "inactive") recorder.stop();
    };

    recorder.start();
    setState("recording");
  }, []);

  const stop = useCallback(() => stopRef.current?.(true), []);
  const cancel = useCallback(() => stopRef.current?.(false), []);
  return { state, seconds, level, start, stop, cancel };
}
