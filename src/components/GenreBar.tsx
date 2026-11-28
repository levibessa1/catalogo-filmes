import type { ComponentType } from 'react';
import type { Genre } from '../../shared/genres';
import { IconBolt, IconCastle, IconHome, IconMountain, IconRocket, IconSmile } from './Icons';

/** Desenhos dos gêneros do Família, para quem ainda não lê escolher sozinho. */
const GENRE_ICONS: Record<number, ComponentType> = {
  28: IconBolt,
  12: IconMountain,
  16: IconSmile,
  10751: IconHome,
  14: IconCastle,
  878: IconRocket,
};

interface Props {
  genres: Genre[];
  selected: number | null;
  onSelect: (id: number | null) => void;
  showIcons: boolean;
}

export function GenreBar({ genres, selected, onSelect, showIcons }: Props) {
  return (
    <nav aria-label="Gêneros" className="genre-bar">
      <button type="button" className="genre-chip" aria-pressed={selected === null} onClick={() => onSelect(null)}>
        Tudo
      </button>
      {genres.map((g) => {
        const Icon = showIcons ? GENRE_ICONS[g.id] : undefined;
        return (
          <button key={g.id} type="button" className="genre-chip" aria-pressed={selected === g.id} onClick={() => onSelect(g.id)}>
            {Icon && <Icon />}
            {g.name}
          </button>
        );
      })}
    </nav>
  );
}
