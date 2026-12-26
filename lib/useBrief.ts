import { useRef, useState } from "react";

const SILENCE =
  "data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/** Speaks a brief aloud. `onProblem` runs when the words can't be played. */
export function useBrief(onProblem: () => void) {
  const player = useRef<HTMLAudioElement | null>(null);
  const last = useRef<{ text: string; url: string } | null>(null);
  const run = useRef(0);
  const [state, setState] = useState<"off" | "loading" | "playing">("off");

  function stop() {
    run.current += 1;
    player.current?.pause();
    setState("off");
  }

  async function play(text: string) {
    const mine = ++run.current;
    const audio = (player.current ??= new Audio());
    audio.onpause = audio.onended = null;
    setState("loading");
    try {
      if (last.current?.text !== text) {
        // iPhones only allow sound that starts inside the tap, so start silence now and swap it later.
        audio.src = SILENCE;
        audio.play().catch(() => {});
        const res = await fetch("/api/brief", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!res.ok) throw new Error(`brief ${res.status}`);
        const url = URL.createObjectURL(await res.blob());
        if (last.current) URL.revokeObjectURL(last.current.url);
        last.current = { text, url };
        if (mine !== run.current) return;
      }
      audio.src = last.current.url;
      await audio.play();
      if (mine !== run.current) return;
      setState("playing");
      audio.onpause = audio.onended = () => setState("off");
    } catch {
      if (mine !== run.current) return;
      setState("off");
      onProblem();
    }
  }

  return { state, play, stop };
}
