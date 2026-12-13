import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ClockCounterClockwise, MusicNote } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useArtworkFallback } from "../lib/useArtworkFallback";
import { normalizeCredit } from "../lib/credits";
import { fmtTime } from "../lib/format";
import { useT } from "../lib/i18n";
import { isLocalId, UNKNOWN_ALBUM } from "../lib/localLibrary";
import { useLyricsOffset } from "../lib/lyricsOffset";
import { instant, quick, useMotionReduced } from "../lib/motion";
import { statsRows, type StatsRow } from "../lib/streamStats";
import { useTrackLyrics } from "../lib/useTrackLyrics";
import { useLocalLibrary } from "../stores/localLibrary";
import { useNowStream } from "../stores/nowStream";
import { usePlayer } from "../stores/player";
import { useSettings } from "../stores/settings";
import { useUI } from "../stores/ui";
import type { Track } from "../types";
import { CanvasVideo } from "./CanvasVideo";
import { Icon } from "./Icon";
import { LikeButton } from "./LikeButton";
import { SyncedLyrics } from "./SyncedLyrics";
import { useCanvasClip } from "./useCanvasClip";
import { useImageReveal } from "./useImageReveal";
import "./StudioRail.css";

function Artwork({ track }: { track: Track }) {
  const t = useT();
  const playing = usePlayer((state) => state.playing);
  const dataSaver = useSettings((state) => state.dataSaver);
  const animate = useSettings((state) => state.animatedCovers);
  const clip = useCanvasClip(track, animate && !dataSaver);
  const art = useArtworkFallback(track.thumb, dataSaver ? 120 : 226);
  const reveal = useImageReveal(art.src);
  const artist = normalizeCredit(track.artist);

  return (
    <section aria-label={t("queue.nowPlaying")} className="flex min-w-0 shrink-0 flex-col gap-3.5">
      <button
        type="button"
        className="studio-stage group relative isolate grid aspect-square shrink-0 place-items-center self-center overflow-hidden rounded-[15px] bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        aria-label={t("player.nowPlayingView")}
        title={t("player.nowPlayingView")}
        onClick={() => useUI.getState().openNowPlaying()}
      >
        {art.src && reveal.shown && <img key={art.src} {...art} alt="" className="studio-backdrop absolute inset-0 size-full object-cover" draggable={false} />}
        <span key={track.id} className="studio-cover relative grid size-[79%] place-items-center overflow-hidden rounded-[9px] bg-wash text-ink-2">
          {art.src ? (
            <img key={art.src} {...art} alt="" draggable={false} ref={reveal.attach} onLoad={reveal.onLoad} className={`size-full object-cover ${reveal.className}`} />
          ) : <Icon icon={MusicNote} size={36} />}
          {clip && <CanvasVideo key={clip} src={clip} playing={playing} className="absolute inset-0 size-full object-cover" />}
        </span>
      </button>
      <div className="flex items-center gap-2.5">
        <div tabIndex={0} className="group/current min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <p title={track.title} className="truncate text-[22px] font-semibold leading-[1.15] tracking-[-.03em] text-ink-1 group-focus-visible/current:whitespace-normal group-focus-visible/current:[overflow-wrap:anywhere]">{track.title}</p>
          <p title={artist} className="mt-1 truncate text-meta text-ink-2 group-focus-visible/current:whitespace-normal group-focus-visible/current:[overflow-wrap:anywhere]">{artist}</p>
        </div>
        <LikeButton track={track} className="hit-area size-9 aria-pressed:text-accent" />
      </div>
    </section>
  );
}

function RailLyrics({ track }: { track: Track }) {
  const duration = usePlayer((state) => state.duration);
  const { lyrics, loading } = useTrackLyrics(track, duration);
  const offset = useLyricsOffset(track.id);
  return (
    <div className="studio-lyrics flex min-h-0 flex-1 flex-col" onKeyDown={(event) => {
      if (event.defaultPrevented || event.key === " ") event.stopPropagation();
    }}>
      <SyncedLyrics key={track.id} lyrics={lyrics} loading={loading} offset={offset} trackKey={track.id} />
    </div>
  );
}

function RailDetails({ track }: { track: Track }) {
  const duration = usePlayer((state) => state.duration || track.duration);
  const stream = useNowStream((state) => state.trackId === track.id ? state.details : null);
  const local = useLocalLibrary((state) => isLocalId(track.id)
    ? state.opened.find((item) => item.id === track.id) ?? state.library.tracks.find((item) => item.id === track.id)
    : undefined);
  const album = track.album || local?.album;
  const length = duration || local?.duration;
  const rows: StatsRow[] = [];
  if (album && album !== UNKNOWN_ALBUM) rows.push({ label: "Album", value: album });
  if (local?.year) rows.push({ label: "Year", value: String(local.year) });
  if (length && length > 0) rows.push({ label: "Duration", value: fmtTime(length) });
  if (stream) rows.push(...statsRows(stream).filter((row) => row.value !== "—"));
  if (!rows.length) return <p className="text-meta text-ink-2">No track details available.</p>;
  return (
    <dl className="flex flex-col gap-3 text-meta tabular-nums">
      {rows.map(({ label, value }) => (
        <div key={label} className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-ink-2">{label}</dt>
          <dd className="min-w-0 text-right text-ink-1 [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type RailTab = "queue" | "lyrics" | "details" | "recent";

type StudioRailProps = {
  track: Track | null;
  queueMode: boolean;
  queue: ReactNode;
  recent: ReactNode;
};

export function StudioRail({ track, queueMode, queue, recent }: StudioRailProps) {
  const t = useT();
  const reduced = useMotionReduced();
  const [tab, setTab] = useState<RailTab>("queue");
  const group = useId();
  const body = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tabs: { id: RailTab; label: string }[] = [{ id: "queue", label: t("queue.upNext") }];
  if (track) tabs.push({ id: "lyrics", label: t("player.lyrics") }, { id: "details", label: "Details" });
  if (queueMode) tabs.push({ id: "recent", label: t("queue.recent") });
  const active = tabs.some(({ id }) => id === tab) ? tab : "queue";

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [active]);

  function move(event: KeyboardEvent, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === " ") event.stopPropagation();
    const count = tabs.length;
    let next = index;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === "ArrowRight") next = (index + 1) % count;
    else if (event.key === "ArrowLeft") next = (index - 1 + count) % count;
    else return;
    event.preventDefault();
    event.stopPropagation();
    buttons.current[next]?.focus();
    setTab(tabs[next].id);
  }

  return (
    <>
      {tabs.length > 1 && (
        <div role="tablist" aria-label={t("queue.views")} className="mx-4 mb-[15px] flex shrink-0 gap-[3px] rounded-[10px] bg-base p-[3px]">
          {tabs.map(({ id, label }, index) => (
            <button
              key={id}
              ref={(button) => { buttons.current[index] = button; }}
              type="button"
              role="tab"
              title={label}
              id={group + id}
              aria-label={label}
              aria-selected={active === id}
              aria-controls={group}
              tabIndex={active === id ? 0 : -1}
              onKeyDown={(event) => move(event, index)}
              onClick={() => setTab(id)}
              className={"relative isolate grid min-h-8 min-w-0 place-items-center rounded-[7px] px-1 text-xs font-medium text-ink-2 hover:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-selected:text-ink-1 " + (id === "recent" && track ? "w-8 shrink-0" : "flex-1")}
            >
              {active === id && <motion.span aria-hidden="true" layoutId={reduced ? undefined : group} className="absolute inset-0 -z-10 rounded-[7px] bg-selected" transition={reduced ? instant : quick} />}
              {id === "recent" && track ? <Icon icon={ClockCounterClockwise} size={17} /> : <span className="max-w-full truncate">{label}</span>}
            </button>
          ))}
        </div>
      )}
      <div
        id={group}
        ref={body}
        role={tabs.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={tabs.length > 1 ? group + active : undefined}
        className="studio-rail-body overlay-scroll flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto px-4 pb-4"
        data-view={active}
      >
        {active !== "recent" && (track ? <Artwork track={track} /> : <p className="text-meta text-ink-2">Play something and it shows up here.</p>)}
        <motion.div
          key={active}
          className={active === "lyrics" ? "flex min-h-[160px] flex-1 flex-col" : "shrink-0"}
          initial={reduced ? false : { y: 6, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={reduced ? instant : quick}
        >
          {active === "queue" && queue}
          {active === "recent" && recent}
          {active === "lyrics" && track && <RailLyrics track={track} />}
          {active === "details" && track && <RailDetails track={track} />}
        </motion.div>
      </div>
    </>
  );
}
