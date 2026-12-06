import { Button } from "./Button";
import { useT } from "../lib/i18n";

type SliderProps = {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  valueText?: string;
  defaultValue?: number;
};

export function Slider({ label, min, max, step, value, onChange, disabled = false, valueText, defaultValue }: SliderProps) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueText}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-10 [@media(pointer:coarse)]:h-11 w-28 min-w-0 flex-1 cursor-pointer accent-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-default disabled:opacity-[var(--disabled-opacity)]"
      />
      {defaultValue !== undefined && (
        <Button variant="ghost" className="!px-2" aria-label={t("settings.slider.reset", { label })}
          disabled={disabled || value === defaultValue} onClick={() => onChange(defaultValue)}>
          {t("settings.action.reset")}
        </Button>
      )}
    </div>
  );
}
