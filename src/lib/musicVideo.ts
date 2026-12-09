import { useEffect, useState } from "react";
import type { Track } from "../types";
import { artistNamesOf } from "./artistMatch";
import { registerStreamUrl, streamProxyPort } from "./bridge";
import { asArray, at, collect, getSearchSession, MARKET, parseDuration, text } from "./innertube";
import { resolveVideoStream, streamTtlMs } from "./resolveStream";
import { foldText, parseSearchPage, SEARCH_FILTER_PARAMS } from "./searchParse";

export type MusicVideo = { videoId: string; url: string };

type CacheEntry = { video: MusicVideo | null; expiresAt: number };
type Lookup = { controller: AbortController; promise: Promise<MusicVideo | null>; subscribers: number };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const OFFICIAL_VIDEO = "MUSIC_VIDEO_TYPE_OMV";
const OFFICIAL_VIDEO_SUFFIX = /\s*(?:\(official (?:music )?video\)|\[official (?:music )?video\]|(?:[-–—|]\s*)official (?:music )?video)\s*$/i;
const CACHE_LIMIT = 50;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Lookup>();

function isVideoId(value: unknown): value is string {
  return typeof value === "string" && VIDEO_ID.test(value);
}

function videoType(endpoint: unknown): unknown {
  return at(endpoint, "watchEndpointMusicSupportedConfigs", "watchEndpointMusicConfig", "musicVideoType");
}

function cleanVideoTitle(title: string): string {
  return foldText(title.replace(OFFICIAL_VIDEO_SUFFIX, ""));
}

function matches(track: Track, candidate: Track, duration: number): boolean {
  const title = cleanVideoTitle(candidate.title);
  const songTitle = foldText(track.title);
  const artist = foldText(track.artist);
  const expected = artistNamesOf(artist).sort();
  const actual = artistNamesOf(foldText(candidate.artist)).sort();
  const runtime = candidate.duration ?? 0;
  return (title === songTitle || title === `${artist} - ${songTitle}`)
    && expected.length > 0
    && expected.length === actual.length
    && expected.every((name, index) => name === actual[index])
    && duration > 0
    && runtime > 0
    && Math.abs(duration - runtime) <= 15;
}

async function findVideoId(track: Track, signal: AbortSignal): Promise<string | null> {
  const { innertube } = await getSearchSession(MARKET);
  signal.throwIfAborted();
  const next = await innertube.actions.execute("/next", {
    videoId: track.id,
    playlistId: `RDAMVM${track.id}`,
    enablePersistentPlaylistPanel: true,
    watchEndpointMusicSupportedConfigs: {
      watchEndpointMusicConfig: { hasPersistentPlaylistPanel: true, musicVideoType: "MUSIC_VIDEO_TYPE_ATV" },
    },
    client: "YTMUSIC",
  }).catch(() => null);
  signal.throwIfAborted();

  const current = at(next?.data, "currentVideoEndpoint", "watchEndpoint");
  if (at(current, "videoId") === track.id && videoType(current) === OFFICIAL_VIDEO) return track.id;

  const wrapper = collect(next?.data, "playlistPanelVideoWrapperRenderer").find(
    (row) => at(row, "primaryRenderer", "playlistPanelVideoRenderer", "videoId") === track.id,
  );
  for (const item of asArray(wrapper?.counterpart)) {
    const counterpart = at(item, "counterpartRenderer", "playlistPanelVideoRenderer");
    const id = at(counterpart, "videoId");
    if (isVideoId(id) && videoType(at(counterpart, "navigationEndpoint", "watchEndpoint")) === OFFICIAL_VIDEO) {
      return id;
    }
  }

  const seed = collect(next?.data, "playlistPanelVideoRenderer").find((row) => row.videoId === track.id);
  const trackDuration = track.duration ?? 0;
  const duration = trackDuration > 0 ? trackDuration : parseDuration(text(seed?.lengthText));
  if (!track.title.trim() || !track.artist.trim() || duration <= 0) {
    if (!next?.success || duration <= 0) throw new Error("Could not verify the song's music video");
    return null;
  }

  const query = `${track.title.trim()} ${track.artist.trim()} official video`;
  const search = await innertube.actions.execute("/search", {
    query,
    params: SEARCH_FILTER_PARAMS.videos,
    client: "YTMUSIC",
  });
  signal.throwIfAborted();
  if (!search.success) throw new Error("Music video search failed");

  const official = collect(search.data, "musicResponsiveListItemRenderer").filter((row) => {
    const endpoints = collect(row, "watchEndpoint");
    const id = at(row, "playlistItemData", "videoId") ?? endpoints[0]?.videoId;
    return isVideoId(id) && endpoints.some((watch) => watch.videoId === id && videoType(watch) === OFFICIAL_VIDEO);
  });
  const { rows } = parseSearchPage(official.map((row) => ({ musicResponsiveListItemRenderer: row })), true);
  const match = rows.find((row) => row.kind === "track" && matches(track, row.track, duration));
  if (match?.kind === "track") return match.track.id;
  if (!next?.success) throw new Error("Could not check for a linked music video");
  return null;
}

async function lookupVideo(track: Track, signal: AbortSignal): Promise<CacheEntry> {
  const videoId = await findVideoId(track, signal);
  if (!videoId) return { video: null, expiresAt: Infinity };
  signal.throwIfAborted();
  const upstream = await resolveVideoStream(videoId, signal);
  signal.throwIfAborted();
  const port = await streamProxyPort();
  signal.throwIfAborted();
  const key = `${videoId}#music-video`;
  await registerStreamUrl(key, upstream);
  const now = Date.now();
  return {
    video: { videoId, url: `http://127.0.0.1:${port}/?id=${encodeURIComponent(key)}` },
    expiresAt: now + streamTtlMs(upstream, now),
  };
}

function requestVideo(track: Track, signal?: AbortSignal): Promise<MusicVideo | null> {
  if (track.episode || !isVideoId(track.id)) return Promise.resolve(null);
  const cached = cache.get(track.id);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.video);

  let lookup = inFlight.get(track.id);
  if (!lookup || lookup.controller.signal.aborted) {
    const controller = new AbortController();
    const promise = lookupVideo(track, controller.signal).then(({ video, expiresAt }) => {
      controller.signal.throwIfAborted();
      cache.delete(track.id);
      cache.set(track.id, { video, expiresAt });
      const oldest = cache.keys().next().value;
      if (cache.size > CACHE_LIMIT && oldest !== undefined) cache.delete(oldest);
      return video;
    }).catch(() => null).finally(() => {
      if (inFlight.get(track.id)?.controller === controller) inFlight.delete(track.id);
    });
    lookup = { controller, promise, subscribers: 0 };
    inFlight.set(track.id, lookup);
  }

  const shared = lookup;
  shared.subscribers++;
  if (!signal) return shared.promise;
  const unsubscribe = () => {
    shared.subscribers--;
    queueMicrotask(() => {
      if (shared.subscribers === 0) shared.controller.abort();
    });
  };
  signal.addEventListener("abort", unsubscribe, { once: true });
  return shared.promise.finally(() => signal.removeEventListener("abort", unsubscribe));
}

export function findMusicVideo(track: Track): Promise<MusicVideo | null> {
  return requestVideo(track);
}

export function useMusicVideo(track: Track | null, enabled: boolean): MusicVideo | null {
  const trackId = enabled && !track?.episode ? track?.id : undefined;
  const [settled, setSettled] = useState<{ id: string; video: MusicVideo | null } | null>(null);

  useEffect(() => {
    if (!track || !trackId) return;
    const controller = new AbortController();
    void requestVideo(track, controller.signal).then((video) => {
      if (!controller.signal.aborted) setSettled({ id: trackId, video });
    });
    return () => controller.abort();
  }, [trackId]);

  return trackId && settled?.id === trackId ? settled.video : null;
}
