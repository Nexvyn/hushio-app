import { useState } from "react";
import { thumbArtwork } from "./artwork";

// Some providers only serve certain sizes. Use the player's thumbnail as a fallback.
export function useArtworkFallback(thumb: string | null | undefined, size: number) {
  const original = thumb?.trim() ?? "";
  const requested = thumbArtwork(original, size);
  const [retry, setRetry] = useState<{ original: string; requested: string; src: string } | null>(null);
  const src = retry?.original === original && retry.requested === requested ? retry.src : requested;

  function onError() {
    if (!src) return;
    // A non-empty requested URL means thumbArtwork accepted the original scheme.
    const sources = [...new Set([requested, thumbArtwork(original, 56), original])];
    setRetry({ original, requested, src: sources[sources.indexOf(src) + 1] ?? "" });
  }

  return { src, onError };
}
