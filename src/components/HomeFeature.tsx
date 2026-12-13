import { useState } from "react";
import { MusicNotes, Play } from "@phosphor-icons/react";
import type { FeaturedItem } from "./phone/PhoneFeatured";
import type { MenuSource } from "./ContextMenu";
import { ActionMenu } from "./ActionMenu";
import { PlayRound } from "./PlayRound";
import { Icon } from "./Icon";
import { thumbArtwork } from "../lib/artwork";
import { t } from "../lib/i18n";
import { startPlaySource } from "../lib/playSource";
import { useNavigation } from "../stores/navigation";
import { usePlayer } from "../stores/player";

type HomeFeatureProps = { item: FeaturedItem; menu: MenuSource; studio: boolean };

export function HomeFeature({ item, menu, studio }: HomeFeatureProps) {
  const navigate = useNavigation(state => state.navigate);
  const playing = usePlayer(state => state.playing && !state.buffering && state.playingFrom === item.title);
  const [pending, setPending] = useState(false);
  const [failedArt, setFailedArt] = useState<string>();
  const art = thumbArtwork(item.thumb, 200);
  const open = () => navigate(item.target);
  const play = async () => {
    setPending(true);
    try {
      await startPlaySource(item.source);
    } finally {
      setPending(false);
    }
  };

  if (!studio) return (
    <section className="home-feature" aria-label="Featured recommendation">
      <button type="button" onClick={open} className="home-feature-open">
        {item.thumb && <img loading="lazy" decoding="async" src={item.thumb} alt="" className="home-feature-art" />}
        <span className="home-feature-copy"><span className="home-eyebrow">Picked for you</span><span className="home-feature-title">{item.title}</span>{item.subtitle && <span className="home-feature-subtitle">{item.subtitle}</span>}</span>
      </button><PlayRound onClick={play} />
    </section>
  );

  return (
    <section className="studio-feature" aria-label="Featured recommendation" data-playing={playing}>
      <div className="min-w-0">
        <h2><button type="button" onClick={open} title={item.title}>{item.title}</button></h2>
        {item.subtitle && <p title={item.subtitle}>{item.subtitle}</p>}
        <div className="studio-actions">
          <button type="button" onClick={play} disabled={pending} aria-busy={pending}
            aria-label={t("playback.play") + " " + item.title}>
            <Icon icon={Play} weight="fill" size={16} />{pending ? "Loading…" : t("playback.play")}
          </button>
          <ActionMenu items={menu} label={"Options for " + item.title} triggerClass="studio-options" />
        </div>
      </div>
      <button type="button" className="studio-sleeve" aria-label={"Open " + item.title} onClick={open}>
        <span className="studio-vinyl" />
        <span className="studio-art">
          {art && failedArt !== art ? <img alt="" src={art} onError={() => setFailedArt(art)} /> : <Icon icon={MusicNotes} size={42} />}
        </span>
      </button>
    </section>
  );
}
