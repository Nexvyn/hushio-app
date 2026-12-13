import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { animate, motion, type AnimationPlaybackControls } from "motion/react";
import { Crosshair } from "@phosphor-icons/react";
import { Icon } from "./Icon";
import { getPlaybackPosition } from "../lib/audio";
import type { LyricsResult, SyncedLyricLine } from "../lib/bridge";
import {
  activeLineIndex,
  estimatedWordEnd,
  isSectionLabel,
  lyricFalloff,
  resolveWordSpans,
  SEEK_LEAD_IN_S,
  sweepWindow,
  visibleLyricLines,
  wordPercent,
} from "../lib/lyricsLines";
import { LYRICS_LOADING_LINES, pickLyricsLine } from "../lib/lyricsPhrases";
import { DURATION_MS, EASE_IN_OUT, EASE_OUT, useMotionReduced } from "../lib/motion";
import { romanize } from "../lib/romanize";
import { usePhone } from "../lib/usePhone";
import { usePlayer } from "../stores/player";
import { useSettings } from "../stores/settings";
import "./SyncedLyrics.css";

const LOADING_DELAY_MS = 300;
const GLIDE_CANCEL_SCREENS = 1.5;
const DEPTH_TRANSITION = "opacity var(--dur-settle) var(--ease-out), color var(--dur-quick) var(--ease-out), filter var(--dur-quick) var(--ease-out)";
const BROWSE_DRAG_PX = 6;
const CLICK_MOVE_PX = 5;
const EDGE_MASK = "linear-gradient(to right, transparent 0%, black 24px, black calc(100% - 24px), transparent 100%)";
const FADE_MASK = "linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)";
const ART_FADE_MASK = "linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)";
const GLOW = "drop-shadow(0 0 22px rgb(var(--ink-1) / 0.28))";
const FOCUS_RING = "rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
const LINE_CLASS = "font-display text-[calc(40px*var(--lyric-scale))] leading-[1.25] tracking-[-0.03em] font-extrabold";
const ART_LINE_CLASS = "text-[calc(30px*var(--lyric-scale))] leading-[1.28] tracking-[-0.01em] font-medium [font-family:var(--font-lyric)] font-synthesis-none";
const SUB_CLASS = "font-display text-[calc(22px*var(--lyric-scale))] leading-[1.3] font-bold";
const ART_SUB_CLASS = "text-[calc(22px*var(--lyric-scale))] leading-[1.3] font-medium [font-family:var(--font-lyric)] font-synthesis-none";
const PHONE_LINE_CLASS = "text-section font-semibold";
const PHONE_SUB_CLASS = "text-body leading-[22px] font-medium";
const TRANSLATION_CLASS = "text-body font-medium";
const BROWSING_OPACITY = 0.8;
const RTL_SCRIPT = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

type SyncedLyricsProps = {
  lyrics: LyricsResult | null;
  loading: boolean;
  offset?: number;
  trackKey?: string;
  onArt?: boolean;
  translate?: boolean;
};

function scrollTargetFor(scroller: HTMLElement, line: Element): number {
  const lineBox = line.getBoundingClientRect();
  const scrollerBox = scroller.getBoundingClientRect();
  // The overlay scales during entry. Convert viewport distances to scroll coordinates.
  const scale = scrollerBox.height / scroller.clientHeight || 1;
  const center = (lineBox.top - scrollerBox.top + lineBox.height / 2) / scale;
  return Math.max(0, scroller.scrollTop + center - scroller.clientHeight / 2);
}

function LoadingLine({ phrase, onArt }: { phrase: string; onArt: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), LOADING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="flex justify-center py-12">
      {visible && (
        <p className={`font-display text-section tracking-[-0.02em] ${onArt ? "font-semibold text-art/[0.55]" : "font-extrabold text-ink-1/55"}`}>
          {phrase}
        </p>
      )}
    </div>
  );
}

function WordLine({
  line,
  end,
  offset,
  still,
  blur,
  onArt,
  lineClass,
}: {
  line: SyncedLyricLine;
  end: number;
  offset: number;
  still: boolean;
  blur: boolean;
  onArt: boolean;
  lineClass: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const pausedAt = usePlayer((state) => state.playing ? null : state.position);
  const words = useMemo(() => {
    if (line.words?.length) {
      const spans = resolveWordSpans(line.words, line.time, end);
      return line.words.map(({ text }, index) => ({ text, ...spans[index] }));
    }

    // Plain LRC provides a line interval only. Space words evenly within it.
    const parts = line.text.trim().split(/\s+/);
    const step = (end - line.time) / parts.length;
    return parts.map((text, i) => ({ text, start: line.time + step * i, end: line.time + step * (i + 1) }));
  }, [line, end]);

  useLayoutEffect(() => {
    if (!root.current) return;
    const nodes = root.current.querySelectorAll<HTMLElement>("[data-word]");
    const color = onArt ? "var(--on-art)" : "var(--ink-1)";
    const angle = RTL_SCRIPT.test(line.text) ? 270 : 90;
    let previous = -1;
    let live = -1;
    let frame = 0;
    const draw = () => {
      const time = (pausedAt ?? getPlaybackPosition()) - offset;
      const next = words.findIndex((word) => word.end > time);
      const cursor = next === -1 ? words.length : next;
      const current = words[cursor]?.start <= time ? cursor : -1;
      // Only the current word needs a per-frame update. CSS handles the surrounding fades.
      if (previous !== cursor || live !== current) {
        if (live >= 0) nodes[live].style.backgroundImage = "";
        previous = cursor;
        live = current;
        nodes.forEach((node, index) => {
          const distance = index - cursor;
          node.dataset.word = index === live ? "live" : distance < 0 ? "past" : "next";
          node.style.opacity = distance < 0 ? String(Math.max(0.34, 1 + distance * 0.16)) : index === live ? "1" : "0.78";
          node.style.filter = blur && distance > 0 ? `blur(${Math.min(1.8, distance * 0.45)}px)` : "";
        });
      }
      if (live >= 0) {
        const percent = wordPercent(time, words[live]);
        nodes[live].style.backgroundImage = `linear-gradient(${angle}deg, rgb(${color}) ${percent}%, rgb(${color} / 0.66) ${percent}%)`;
      }
      if (pausedAt === null) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      if (live >= 0) nodes[live].style.backgroundImage = "";
    };
  }, [blur, line.text, offset, onArt, pausedAt, words]);

  return (
    <span ref={root} className={lineClass} data-word-motion={still ? "off" : "on"}>
      {words.map(({ text }, index) => (
        <span key={index}>
          {index > 0 ? " " : ""}
          <span data-word="">{text}</span>
        </span>
      ))}
    </span>
  );
}

function GapDots({ opacity, onArt }: { opacity: number; onArt: boolean }) {
  return (
    <div
      role="img"
      aria-label="Instrumental"
      title="Instrumental"
      className="flex items-center gap-1.5 py-1"
      style={{ opacity: Math.max(0.15, opacity) }}
    >
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className={`h-1.5 w-1.5 rounded-full ${onArt ? "bg-art" : "bg-ink-1/80"}`}
          style={onArt ? undefined : { boxShadow: "0 0 12px rgba(255,255,255,0.5)" }}
        />
      ))}
    </div>
  );
}

function SourceCredit({ source, onArt }: { source: string; onArt: boolean }) {
  if (!source) return null;
  return <p className={`pt-4 text-meta font-medium ${onArt ? "text-art/[0.55]" : "text-ink-2"}`}>Lyrics from {source}</p>;
}

function EmptyText({ onArt }: { onArt: boolean }) {
  return <p className={`py-16 text-center text-base ${onArt ? "text-art/[0.55]" : "text-ink-2"}`}>No lyrics available for this track.</p>;
}

export function SyncedLyrics({ lyrics, loading, offset = 0, trackKey, onArt = false, translate = false }: SyncedLyricsProps) {
  const playing = usePlayer((state) => state.playing);
  const seek = usePlayer((state) => state.seek);
  const syncedOn = useSettings((state) => state.syncedLyrics);
  const blurOn = useSettings((state) => state.blurUnfocusedLyrics);
  const romanOn = useSettings((state) => state.romanizeLyrics);
  const reduceAnimation = useSettings((state) => state.reduceAnimation);
  const reduceBlur = useSettings((state) => state.reduceDynamicBlur);
  const still = useMotionReduced() || reduceAnimation;
  const phone = usePhone();
  const blurLines = blurOn && !still && !reduceBlur && !phone;
  const source = lyrics?.source ?? "";
  const phrase = useMemo(() => pickLyricsLine(LYRICS_LOADING_LINES, trackKey ?? source), [trackKey, source]);

  const synced = lyrics?.synced ?? null;
  const lines = useMemo(() => {
    const visible = synced ? visibleLyricLines(synced) : [];
    return visible.length > 0 ? visible : null;
  }, [synced]);

  const staticText = useMemo(() => {
    if (lyrics?.plain?.trim()) return lyrics.plain;
    const joined = (synced ?? [])
      .map((line) => line.text.trim())
      .filter((text) => text !== "")
      .join("\n");
    return joined === "" ? null : joined;
  }, [lyrics, synced]);

  const activeIndex = usePlayer((state) => lines ? activeLineIndex(lines, state.position - offset) : -1);
  const anchorIndex = Math.max(0, activeIndex);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const glideRef = useRef<AnimationPlaybackControls | null>(null);
  const lastRow = useRef<Element | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const markBrowsing = useCallback(() => {
    glideRef.current?.stop();
    setBrowsing(true);
  }, []);

  const returnToCurrent = () => {
    contentRef.current?.querySelector<HTMLButtonElement>("button[tabindex='0']")?.focus({ preventScroll: true });
    setBrowsing(false);
  };

  useLayoutEffect(() => {
    setBrowsing(false);
  }, [trackKey, syncedOn]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const content = contentRef.current;
    const row = content?.children[anchorIndex];
    if (!scroller || !content || !row || browsing) {
      lastRow.current = null;
      return;
    }

    let target: number | undefined;
    const center = (glide: boolean) => {
      if (!scroller.clientHeight) return;
      const next = scrollTargetFor(scroller, row);
      if (target !== undefined && Math.abs(target - next) < 1) return;
      target = next;
      const from = scroller.scrollTop;
      glideRef.current?.stop();
      if (!glide || still || Math.abs(next - from) > scroller.clientHeight * GLIDE_CANCEL_SCREENS) {
        scroller.scrollTop = next;
        return;
      }
      glideRef.current = animate(from, next, {
        duration: DURATION_MS.lyricScroll / 1000,
        ease: EASE_OUT,
        onUpdate: (value) => { scroller.scrollTop = value; },
      });
    };
    center(lastRow.current !== null && row !== lastRow.current);
    lastRow.current = row;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => center(false));
    observer?.observe(scroller);
    observer?.observe(content);
    observer?.observe(row);
    return () => {
      observer?.disconnect();
      glideRef.current?.stop();
    };
  }, [anchorIndex, lines, still, browsing, loading, syncedOn, translate, romanOn]);

  if (loading) return <LoadingLine phrase={phrase} onArt={onArt} />;

  if (!staticText) return <EmptyText onArt={onArt} />;

  if (!syncedOn || !lines) {
    return (
      <div data-lyrics-scroll="" className="flex min-h-0 flex-1 flex-col overflow-y-auto no-scrollbar">
        <pre className={`whitespace-pre-wrap py-2 font-sans text-body leading-7 ${onArt ? "text-art/[0.55]" : "text-ink-2"}`}>{staticText}</pre>
        <SourceCredit source={source} onArt={onArt} />
      </div>
    );
  }

  const fadeMask = onArt ? ART_FADE_MASK : FADE_MASK;
  const seekable = (line: SyncedLyricLine) => !line.gap && !isSectionLabel(line.text);
  let tabStop = anchorIndex;
  while (tabStop < lines.length && !seekable(lines[tabStop])) tabStop++;
  if (tabStop === lines.length) {
    while (tabStop > 0 && !seekable(lines[--tabStop])) continue;
  }
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && browsing) {
      event.preventDefault();
      event.stopPropagation();
      returnToCurrent();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      dragged.current = false;
      event.stopPropagation();
      return;
    }
    if (event.key === "PageUp" || event.key === "PageDown") {
      markBrowsing();
      event.stopPropagation();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-line]"));
    if (!buttons.length) return;
    event.preventDefault();
    event.stopPropagation();
    markBrowsing();
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : index + step;
    const button = buttons[Math.min(buttons.length - 1, Math.max(0, next))];
    button.focus({ preventScroll: true });
    event.currentTarget.scrollTop = scrollTargetFor(event.currentTarget, button);
  };

  const renderLine = (line: SyncedLyricLine, index: number) => {
    const focus = !browsing;
    const distance = Math.abs(index - anchorIndex);
    const active = index === activeIndex;
    const current = index === anchorIndex;
    const fall = lyricFalloff(index - anchorIndex);
    const past = index < anchorIndex;
    const faded = focus && playing && past ? Math.max(0.22, 1 - distance * 0.19) : 1;
    const opacity = phone ? (browsing ? BROWSING_OPACITY : fall.opacity) : faded;
    const phoneMotion = still
      ? { transition: `opacity ${DURATION_MS.lyricFocusReduced}ms ease-out` }
      : {
          transition: `opacity ${DURATION_MS.lyricFocus}ms var(--ease-in-out)`,
        };
    const motionStyle = phone
      ? phoneMotion
      : still
        ? { transition: "none" }
        : { transition: DEPTH_TRANSITION };
    if (line.gap) {
      return (
        <div key={index} style={{ ...motionStyle, opacity }}>
          <GapDots opacity={opacity} onArt={onArt} />
        </div>
      );
    }
    if (isSectionLabel(line.text)) {
      return (
        <h3 key={index} className={`pt-2 text-body ${onArt ? "font-medium text-art/[0.45]" : "font-semibold text-ink-2"}`}>
          {line.text.trim().slice(1, -1)}
        </h3>
      );
    }

    const canBlur = focus && blurLines && !past;
    const blurPx = canBlur && playing && distance >= 2 ? Math.min(2, distance * 0.75)
      : canBlur && onArt && distance > 2 ? 1 : 0;
    const roman = romanOn ? (line.roman ?? romanize(line.text)) : null;
    const wordSynced = active && focus && (Boolean(line.words?.length) || (!phone && playing));
    const filters = blurPx ? `blur(${blurPx}px)` : !onArt && current && focus && blurLines && !wordSynced ? GLOW : "";
    const ink = phone
      ? onArt ? "text-art" : active ? "text-ink-1" : "text-ink-2"
      : onArt ? (active ? "text-art" : browsing ? "text-art/80" : "text-art/[0.45]")
        : current ? "text-ink-1" : browsing || distance <= 2 ? "text-ink-2" : "text-ink-3";
    const subInk = onArt ? "text-art/[0.45]" : "text-ink-2";
    const subClass = phone ? PHONE_SUB_CLASS : onArt ? ART_SUB_CLASS : SUB_CLASS;
    const lineClass = phone
      ? PHONE_LINE_CLASS
      : onArt ? ART_LINE_CLASS : LINE_CLASS;
    const rtl = RTL_SCRIPT.test(line.text);
    const translation = translate ? line.translation : undefined;
    return (
      <motion.button
        key={index}
        type="button"
        data-line
        aria-current={active ? "true" : undefined}
        tabIndex={index === tabStop ? 0 : -1}
        title="Jump here"
        onClick={() => {
          if (dragged.current) return;
          setBrowsing(false);
          seek(Math.max(0, line.time + offset - SEEK_LEAD_IN_S));
        }}
        dir="auto"
        className={`group block w-full text-start ${ink} ${FOCUS_RING}`}
        animate={phone ? { opacity } : undefined}
        transition={phone ? (still ? { duration: DURATION_MS.lyricFocusReduced / 1000 } : { duration: DURATION_MS.lyricFocus / 1000, ease: EASE_IN_OUT }) : undefined}
        style={{
          ...(phone ? {} : motionStyle),
          opacity: phone ? undefined : opacity,
          filter: filters || undefined,
          maxWidth: phone ? "100%" : undefined,
          overflowWrap: "anywhere",
          transformOrigin: rtl ? "right center" : "left center",
        }}
      >
        <span className="block">
          {wordSynced ? (
            <WordLine
              line={line}
              end={line.words?.length ? sweepWindow(lines, index)[1] : estimatedWordEnd(lines, index)}
              blur={blurLines && playing}
              offset={offset}
              still={still}
              onArt={onArt}
              lineClass={lineClass}
            />
          ) : (
            <span className={lineClass}>
              {line.text}
            </span>
          )}
          {line.bg && <span className={`mt-1 block opacity-70 ${subClass}`}>{line.bg.text}</span>}
          {roman && <span className={`mt-1 block ${subInk} ${subClass}`}>{roman}</span>}
          {translation && <span className={`mt-1 block ${subInk} ${TRANSLATION_CLASS}`}>{translation}</span>}
        </span>
      </motion.button>
    );
  };

  return (
    <div className="relative -mx-6 flex min-h-0 flex-1" style={{ maskImage: EDGE_MASK, WebkitMaskImage: EDGE_MASK }}>
      <motion.button
        type="button"
        aria-label="Back to current lyric"
        aria-hidden={!browsing}
        tabIndex={browsing ? 0 : -1}
        title="Back to current lyric"
        onClick={returnToCurrent}
        initial={false}
        animate={browsing ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
        transition={still ? { duration: 0 } : { duration: DURATION_MS.fade / 1000, ease: EASE_IN_OUT }}
        style={{ pointerEvents: browsing ? "auto" : "none" }}
        className={`absolute bottom-4 right-6 z-20 grid h-9 w-9 place-items-center rounded-full bg-ink-1 text-base shadow-sm hover:opacity-90 ${FOCUS_RING}`}
      >
        <Icon icon={Crosshair} />
      </motion.button>
      <div
        ref={scrollerRef}
        data-lyrics-scroll=""
        className="no-scrollbar absolute inset-0 touch-pan-y overflow-x-hidden overflow-y-auto px-6"
        style={{ maskImage: fadeMask, WebkitMaskImage: fadeMask, overflowAnchor: "none" }}
        onKeyDown={moveFocus}
        onWheel={markBrowsing}
        onTouchMove={markBrowsing}
        onPointerDown={(event) => {
          dragged.current = false;
          pressAt.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const press = pressAt.current;
          if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > BROWSE_DRAG_PX) markBrowsing();
        }}
        onPointerUp={(event) => {
          const press = pressAt.current;
          dragged.current = press !== null && Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_MOVE_PX;
          pressAt.current = null;
        }}
        onPointerCancel={() => {
          dragged.current = true;
          pressAt.current = null;
        }}
      >
        <div aria-hidden="true" style={{ height: "50%" }} />
        <div ref={contentRef} data-lyrics-follow="" className={`flex flex-col ${phone ? "space-y-3.5" : "space-y-5"}`}>
          {lines.map(renderLine)}
        </div>
        <SourceCredit source={source} onArt={onArt} />
        <div aria-hidden="true" style={{ height: "50%" }} />
      </div>
    </div>
  );
}
