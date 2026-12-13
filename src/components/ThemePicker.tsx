import { Check, Drop, Monitor, MoonStars, Sun } from "@phosphor-icons/react";
import { useId, useRef, useState, useEffect } from "react";
import { useT } from "../lib/i18n";
import { useArtworkFallback } from "../lib/useArtworkFallback";
import { currentTrack, usePlayer } from "../stores/player";
import { useSettings } from "../stores/settings";
import { Icon } from "./Icon";
import "./ThemePicker.css";

const schemes = [
  { id: "system", icon: Monitor },
  { id: "light", icon: Sun },
  { id: "dark", icon: MoonStars },
] as const;

export function ThemePicker() {
  const t = useT();
  const name = useId();
  const liquid = useSettings((state) => state.liquidGlass);
  const scheme = useSettings((state) => state.theme);
  const thumb = usePlayer((state) => currentTrack(state)?.thumb);
  const art = useArtworkFallback(thumb, 56);
  return (
    <div className="theme-picker" onKeyDown={(event) => {
      // Arrow keys and Space belong to the radio controls while focused.
      if (event.key.startsWith("Arrow") || event.key === " ") event.stopPropagation();
    }}>
      <div className="theme-options" role="radiogroup" aria-label={t("settings.row.theme")}>
        {[false, true].map((glass) => (
          <label key={String(glass)} className="theme-option">
            <input type="radio" name={name} checked={glass === liquid}
              onChange={() => useSettings.getState().setValue("liquidGlass", glass)} />
            <span aria-hidden="true" className={glass ? "theme-sample liquid-sample" : "theme-sample"}>
              <span className="sample-library" />
              <span className="sample-feature">
                <span className="sample-disc" />
                {art.src && <img {...art} alt="" draggable={false} />}
              </span>
              <span className="sample-queue" />
            </span>
            <span className="theme-label">
              {glass ? t("settings.row.liquidGlass") : t("settings.choice.studio")}
              {glass === liquid && <Icon icon={Check} weight="bold" size={16} />}
            </span>
          </label>
        ))}
      </div>
      <div className="theme-schemes" role="radiogroup" aria-label={t("settings.row.colorScheme")}>
        {schemes.map(({id, icon}) => (
          <label key={id}>
            <input type="radio" name={name + "-scheme"} checked={scheme === id}
              onChange={() => useSettings.getState().setTheme(id)} />
            <Icon icon={icon} size={17} />
            {t(`settings.choice.${id}`)}
          </label>
        ))}
      </div>
    </div>
  );
}

export function ThemePopover({ className }: { className: string }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const liquid = useSettings((state) => state.liquidGlass);
  const mode = useSettings((state) => state.theme);
  const glyph = liquid ? Drop : schemes.find((scheme) => scheme.id === mode)?.icon ?? Monitor;

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    root.current?.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open]);

  return (
    <div ref={root} className="theme-anchor" onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      } else if (event.key === " ") event.stopPropagation();
    }}>
      <button ref={trigger} type="button" className={className} title={t("settings.row.theme")}
        aria-label={t("settings.row.theme")} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <Icon icon={glyph} weight={liquid ? "fill" : "regular"} />
      </button>
      {open && (
        <div id={id} className="theme-popover" role="dialog" aria-label={t("settings.row.theme")}>
          <h2>{t("settings.row.theme")}</h2>
          <ThemePicker />
        </div>
      )}
    </div>
  );
}
