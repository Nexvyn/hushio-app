import { isValidElement, useId, type MouseEvent, type ReactNode } from "react";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { SETTINGS_SIZE, SETTINGS_SPACE, SETTINGS_TYPE } from "../lib/settingsDesign";
import { usePhone } from "../lib/usePhone";
import { RadioGroup } from "./RadioGroup";
import { Slider } from "./Slider";
import { Switch } from "./Switch";

export type SettingRowProps = {
  icon: PhosphorIcon;
  title: string;
  note?: string;
  searchTerms?: string[];
  value?: string;
  control?: ReactNode;
  toggle?: { checked: boolean; onChange: (checked: boolean) => void };
  disabled?: boolean;
  danger?: boolean;
  stacked?: boolean;
  compact?: boolean;
};

function isMultiControl(control: ReactNode): boolean {
  return isValidElement(control) && (control.type === Slider || control.type === RadioGroup);
}

export function SettingRow({
  title,
  note,
  value,
  control,
  toggle,
  disabled = false,
  danger = false,
  stacked = false,
  compact = false,
}: SettingRowProps) {
  const titleId = useId();
  const noteId = useId();
  const phone = usePhone();
  const multiControl = isMultiControl(control);
  const column = stacked || (phone && multiControl);
  const tone = danger ? "text-danger-text" : disabled ? "text-ink-2" : "text-ink-1";

  const controls = (
    <div
      className={`settings-row-controls flex items-center ${SETTINGS_SPACE.controls} ${
        column
          ? `w-full ${phone ? "" : "justify-end"} [&_input[type=range]]:w-auto`
          : "max-w-[65%] shrink-0 flex-wrap justify-end"
      }`}
    >
      {value && <span className={column ? SETTINGS_TYPE.valueStacked : SETTINGS_TYPE.value}>{value}</span>}
      {toggle ? (
        <Switch checked={toggle.checked} disabled={disabled} aria-labelledby={titleId} aria-describedby={note ? noteId : undefined} onCheckedChange={toggle.onChange} />
      ) : (
        control
      )}
    </div>
  );

  function onRowClick(event: MouseEvent<HTMLDivElement>) {
    if (!toggle || disabled) return;
    if (event.target instanceof Element && event.target.closest('[role="switch"]')) return;
    toggle.onChange(!toggle.checked);
  }

  return (
    <div
      onClick={onRowClick}
      className={`${multiControl && !column ? "settings-row-multi " : ""}flex ${compact && !phone ? "min-h-10" : SETTINGS_SIZE.row} ${compact ? "py-0.5" : "py-1.5"} ${
        column ? `flex-col items-stretch ${SETTINGS_SPACE.rows}` : `items-center ${SETTINGS_SPACE.row}`
      } ${toggle && !disabled ? "cursor-pointer" : ""}`}
    >
      <div className={`min-w-0 ${column ? "" : "flex-1"}`}>
        <p id={titleId} className={`${SETTINGS_TYPE.body} [overflow-wrap:anywhere] ${tone}`}>
          {title}
        </p>
        {note && <p id={noteId} className={`mt-1 max-w-[52ch] break-words ${SETTINGS_TYPE.note}`}>{note}</p>}
      </div>
      {controls}
    </div>
  );
}
