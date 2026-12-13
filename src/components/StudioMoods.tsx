import { Cloud, Heart, Lightning, MoonStars } from "@phosphor-icons/react";
import { submitSearch } from "../lib/searchActions";
import { useUI } from "../stores/ui";
import { Icon } from "./Icon";

const moods = [
  { label: "Late night", query: "Late night", icon: MoonStars, color: "#423047" },
  { label: "In love", query: "Love songs", icon: Heart, color: "#663941" },
  { label: "Energy", query: "High energy", icon: Lightning, color: "#5c462c" },
  { label: "Quiet", query: "Quiet acoustic", icon: Cloud, color: "#344b46" },
];

export function StudioMoods() {
  function browse(query: string) {
    useUI.getState().setSearchFilter("playlists");
    submitSearch(query);
  }

  return (
    <section className="studio-moods" aria-label="Browse by mood">
      <h2>Browse by mood</h2>
      <div>
        {moods.map(({ label, query, icon, color }) => (
          <button key={label} type="button" style={{ backgroundColor: color }}
            onClick={() => browse(query)} title={`Browse ${query.toLowerCase()} playlists`}>
            {label}<Icon icon={icon} size={21} />
          </button>
        ))}
      </div>
    </section>
  );
}
