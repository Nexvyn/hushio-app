import { useEffect, useState } from "react";
import { X, Minus, Plus, Square, CopySimple } from "@phosphor-icons/react";
import { Icon } from "./Icon";
import { useSettings, WINDOW_BUTTONS, type SettingsValues } from "../stores/settings";
import { useT } from "../lib/i18n";
import "../styles/captions.css";
import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
  watchWindowMaximized,
} from "../lib/bridge";

const captionButton =
  "flex h-full w-11 items-center justify-center text-ink-2 motion-safe:transition-colors motion-safe:duration-quick motion-safe:ease-out hover:bg-ink-1/[0.06] hover:text-ink-1";

const closeButton =
  "flex h-full w-11 items-center justify-center text-ink-2 motion-safe:transition-colors motion-safe:duration-quick motion-safe:ease-out hover:bg-[rgb(var(--danger))] hover:text-on-danger";

const compactBase =
  "grid h-10 w-10 place-items-center rounded-[12px] [corner-shape:squircle] text-ink-2 motion-safe:transition-colors motion-safe:duration-quick motion-safe:ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

const compactButton = `${compactBase} hover:bg-ink-1/[0.06] hover:text-ink-1`;

const compactCloseButton = `${compactBase} hover:bg-[rgb(var(--danger))] hover:text-on-danger`;

type CaptionButtonsProps = {
  variant?: "default" | "compact";
  side?: SettingsValues["windowControlSide"];
};

export function CaptionButtons({ side, variant }: CaptionButtonsProps) {
  const visible = useSettings((s) => s.showWindowControls && s.windowButtons.length > 0);
  const position = useSettings((s) => s.windowControlSide);
  if (!visible || (side && side !== position)) return null;
  return <WindowControls side={position} variant={variant} />;
}

function WindowControls({ variant = "default", side }: CaptionButtonsProps) {
  const t = useT();
  const mac = useSettings((s) => s.windowControlStyle === "macos");
  const buttons = useSettings((s) => s.windowButtons);
  const watchMaximize = buttons.includes("maximize");
  const [maximized, setMaximized] = useState(false);
  const compact = variant === "compact";

  useEffect(() => {
    if (!watchMaximize) return;
    let stop: (() => void) | undefined;
    let live = true;
    void watchWindowMaximized(setMaximized)
      .then((unlisten) => {
        if (live) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop?.();
    };
  }, [watchMaximize]);

  const order = mac ? (["close", "minimize", "maximize"] as const) : WINDOW_BUTTONS;
  const actions = {
    minimize: { label: t("window.minimize"), icon: Minus, run: minimizeWindow },
    maximize: {
      label: t(maximized ? "window.restore" : "window.maximize"),
      icon: maximized ? CopySimple : mac ? Plus : Square,
      run: toggleMaximizeWindow,
    },
    close: { label: t("dialog.close"), icon: X, run: closeWindow },
  };

  return (
    <div
      data-caption-side={side}
      data-caption-style={mac ? "macos" : "windows"}
      data-tauri-drag-region
      className="flex h-full shrink-0 items-center gap-0"
    >
      {order.filter((id) => buttons.includes(id)).map((id) => {
        const { label, icon, run } = actions[id];
        const standard = id === "close" ? closeButton : captionButton;
        const small = id === "close" ? compactCloseButton : compactButton;
        return (
          <button
            key={id}
            type="button"
            data-caption-action={id}
            aria-label={label}
            title={label}
            onClick={() => void run()}
            className={mac ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" : compact ? small : standard}
          >
            {mac ? <span><Icon icon={icon} size={10} weight="bold" /></span> : <Icon icon={icon} />}
          </button>
        );
      })}
    </div>
  );
}
