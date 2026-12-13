import { AppWindow } from "@phosphor-icons/react";
import { RadioGroup } from "../../components/RadioGroup";
import { SettingRow } from "../../components/SettingRow";
import { useT } from "../../lib/i18n";
import { SETTINGS_DESKTOP } from "../../lib/settingsDesign";
import { useSettings, WINDOW_BUTTONS, type WindowButton } from "../../stores/settings";

const row = "flex flex-wrap items-center justify-between gap-2 py-2";

export function WindowControlSettings() {
  const t = useT();
  const enabled = useSettings((s) => s.showWindowControls);
  const style = useSettings((s) => s.windowControlStyle);
  const side = useSettings((s) => s.windowControlSide);
  const buttons = useSettings((s) => s.windowButtons);
  const setValue = useSettings((s) => s.setValue);
  const labels = { minimize: t("window.minimize"), maximize: t("window.maximize"), close: t("dialog.close") };

  function showAll() {
    useSettings.setState({ showWindowControls: true, windowButtons: [...WINDOW_BUTTONS] });
  }

  function toggleButton(id: WindowButton) {
    const next = buttons.includes(id) ? buttons.filter((button) => button !== id) : [...buttons, id];
    useSettings.setState({ showWindowControls: next.length > 0, windowButtons: next });
  }

  return (
    <div className="w-full">
      <SettingRow
        icon={AppWindow}
        title={t("settings.row.windowControls")}
        toggle={{
          checked: enabled && buttons.length > 0,
          onChange: (show) => show && !buttons.length ? showAll() : setValue("showWindowControls", show),
        }}
      />
      <div className={row}>
        <span className={SETTINGS_DESKTOP.title}>{t("settings.window.style")}</span>
        <RadioGroup
          label={t("settings.window.style")}
          options={[{ value: "windows", label: "Windows" }, { value: "macos", label: "macOS" }]}
          value={style}
          onChange={(value) => setValue("windowControlStyle", value)}
        />
      </div>
      <div className={row}>
        <span className={SETTINGS_DESKTOP.title}>{t("settings.window.side")}</span>
        <RadioGroup
          label={t("settings.window.side")}
          options={[{ value: "left", label: t("settings.window.left") }, { value: "right", label: t("settings.window.right") }]}
          value={side}
          onChange={(value) => setValue("windowControlSide", value)}
        />
      </div>
      <div className={row}>
        <span className={SETTINGS_DESKTOP.title}>{t("settings.window.buttons")}</span>
        <div role="group" aria-label={t("settings.window.buttons")} className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {WINDOW_BUTTONS.map((id) => (
            <label key={id} className="flex min-h-9 cursor-pointer items-center gap-2 text-[0.8125rem] text-ink-1">
              <input
                type="checkbox"
                className="size-4 accent-ink-1"
                checked={enabled && buttons.includes(id)}
                onChange={() => enabled ? toggleButton(id) : useSettings.setState({ showWindowControls: true, windowButtons: [id] })}
              />
              {labels[id]}
            </label>
          ))}
        </div>
      </div>
      {(!enabled || buttons.length < WINDOW_BUTTONS.length) && (
        <div className="flex justify-end pb-2">
          <button type="button" onClick={showAll} className="rounded-md bg-wash px-3 py-2 text-[0.8125rem] font-medium text-ink-1 hover:bg-hover focus-visible:ring-2 focus-visible:ring-focus">
            {t("settings.window.showAll")}
          </button>
        </div>
      )}
    </div>
  );
}
