import { useEffect, useState } from "react";
import { useAuth } from "../stores/auth";
import { useUI } from "../stores/ui";
import type { Market } from "./innertube";
import { marketValue } from "./market";

const REFRESH_MS = 10 * 60 * 1000;

type Page<T> = { key: string; rows: T[]; loadedAt: number; pending?: Promise<T[]> };
type Result<T> = { key: string; rows: T[]; status: "loading" | "loaded" | "failed" };

// Keep one result per view, including an unfinished request if the user navigates away.
export function createBrowsePage<T>(load: (market: Market) => Promise<T[]>, refreshError: string) {
  let cache: Page<T> | undefined;

  function clear() {
    cache = undefined;
  }

  function usePage() {
    const { location, lang } = marketValue();
    const owner = useAuth((state) => state.account.googleSub);
    const key = JSON.stringify([owner, location, lang]);
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<Result<T>>(() =>
      cache?.key === key && cache.loadedAt
        ? { key, rows: cache.rows, status: "loaded" }
        : { key, rows: [], status: "loading" },
    );

    function refresh() {
      if (cache?.key === key) cache.loadedAt = 0;
      setResult((current) => ({ ...current, status: "loading" }));
      setAttempt((value) => value + 1);
    }

    useEffect(() => {
      if (cache?.key !== key) cache = { key, rows: [], loadedAt: 0 };
      const page = cache;
      if (page.loadedAt && Date.now() - page.loadedAt < REFRESH_MS) {
        setResult((current) => current.key === key && current.rows === page.rows && current.status === "loaded"
          ? current : { key, rows: page.rows, status: "loaded" });
        return;
      }
      let live = true;
      page.pending ??= load({ location, lang }).then((rows) => {
        page.rows = rows;
        page.loadedAt = Date.now();
        return rows;
      }).finally(() => { page.pending = undefined; });
      page.pending.then(
        (rows) => { if (live) setResult({ key, rows, status: "loaded" }); },
        () => {
          if (!live) return;
          if (page.rows.length) useUI.getState().toast(refreshError, "error");
          setResult({ key, rows: page.rows, status: page.rows.length ? "loaded" : "failed" });
        },
      );
      return () => { live = false; };
    }, [key, location, lang, attempt]);

    if (result.key !== key) return { rows: [], status: "loading", refresh };
    return { rows: result.rows, status: result.status, refresh };
  }

  return { usePage, clear };
}
