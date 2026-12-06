import { useEffect, useState } from "react";
import { persistRead, persistWrite } from "../lib/bridge";

const STORE_NAME = "guestAvatar";
const STORE_OWNER = "guest";
const FALLBACK_SEED = "hushio-guest";
const COLOURS = ["#5B6B8C", "#7A5C8C", "#4F7A7A", "#8C6B5B", "#6B6F8C"] as const;

type StoredAvatar = { seed: string };

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function useGuestSeed(): string | null {
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    persistRead<StoredAvatar>(STORE_NAME, STORE_OWNER)
      .then(async (stored) => {
        if (stored?.seed) return stored.seed;
        const fresh = crypto.randomUUID();
        await persistWrite(STORE_NAME, { seed: fresh }, STORE_OWNER);
        return fresh;
      })
      .then((value) => {
        if (live) setSeed(value);
      })
      .catch(() => {
        if (live) setSeed(FALLBACK_SEED);
      });
    return () => {
      live = false;
    };
  }, []);
  return seed;
}

export function GuestAvatar() {
  const seed = useGuestSeed();
  const bits = hash(seed ?? FALLBACK_SEED);
  const colour = COLOURS[bits % COLOURS.length] ?? COLOURS[0];
  const pattern = seed === null ? 0 : (bits >>> 4) % 2;
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full" aria-hidden="true">
      <svg viewBox="0 0 40 40" width={40} height={40}>
        <rect width="40" height="40" fill={colour} />
        {pattern === 0 ? (
          <>
            <circle cx="20" cy="16" r="6" fill="#FFFFFF" fillOpacity="0.92" />
            <path d="M8.5 34c1.4-6.6 6-10 11.5-10s10.1 3.4 11.5 10z" fill="#FFFFFF" fillOpacity="0.92" />
          </>
        ) : (
          <>
            <circle cx="14" cy="20" r="7" fill="#FFFFFF" fillOpacity="0.92" />
            <circle cx="26" cy="20" r="7" fill="#FFFFFF" fillOpacity="0.5" />
          </>
        )}
      </svg>
    </span>
  );
}
