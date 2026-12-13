import { ChartBar, ClockCounterClockwise, Compass, GearSix, House, VinylRecord } from "@phosphor-icons/react";
import { t, useT } from "../lib/i18n";
import { useNavigation, type View } from "../stores/navigation";
import { Icon } from "./Icon";

export function StudioNav() {
  useT();
  const current = useNavigation(state => state.view.name);
  const navigate = useNavigation(state => state.navigate);
  const destinations = [
    { name: "home", label: t("nav.home"), icon: House },
    { name: "charts", label: "Charts", icon: Compass },
    { name: "newreleases", label: "New releases", icon: VinylRecord },
    { name: "history", label: t("library.history"), icon: ClockCounterClockwise },
    { name: "replay", label: "Replay", icon: ChartBar },
    { name: "settings", label: "Settings", icon: GearSix },
  ] as const;

  function open(name: View["name"]) {
    navigate(name === "settings" ? { name, param: "display" } : { name });
  }

  return (
    <nav aria-label="Browse" className="studio-nav">
      {destinations.map(({ name, label, icon }) => (
        <button key={name} type="button" aria-label={label} title={label}
          aria-current={current === name ? "page" : undefined} onClick={() => open(name)}>
          <Icon icon={icon} size={19} weight={current === name ? "fill" : "regular"} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
