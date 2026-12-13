import { AnimatePresence, motion } from "motion/react";
import { canvasFade, useMotionReduced } from "../lib/motion";
import { useArtworkFallback } from "../lib/useArtworkFallback";
import { currentTrack, usePlayer } from "../stores/player";
import { LiquidLight } from "./LiquidLight";
import { useImageReveal } from "./useImageReveal";

export function StudioGlass() {
  const thumb = usePlayer(state => currentTrack(state)?.thumb);
  const art = useArtworkFallback(thumb, 56);
  const reveal = useImageReveal(art.src);
  const reduced = useMotionReduced();
  return (
    <div className="studio-glass" aria-hidden="true">
      <LiquidLight src={art.src} />
      {/* WebKit can display local artwork even when it cannot sample its pixels. */}
      <AnimatePresence initial={false}>
        {art.src && (
          <motion.img key={art.src} {...art} alt="" ref={reveal.attach} onLoad={reveal.onLoad}
            initial={{ opacity: 0 }} animate={{ opacity: reveal.shown ? 1 : 0 }}
            exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : canvasFade} />
        )}
      </AnimatePresence>
    </div>
  );
}
