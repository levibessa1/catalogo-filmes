import type { Genre } from '../../shared/genres';

interface Props {
  genres: Genre[];
  selected: number | null;
  onSelect: (id: number | null) => void;
}

export function GenreBar({ genres, selected, onSelect }: Props) {
  return (
    <nav aria-label="Gêneros" className="genre-bar">
      <button type="button" className="genre-chip" aria-pressed={selected === null} onClick={() => onSelect(null)}>
        Tudo
      </button>
      {genres.map((g) => (
        <button key={g.id} type="button" className="genre-chip" aria-pressed={selected === g.id} onClick={() => onSelect(g.id)}>
          {g.name}
        </button>
      ))}
    </nav>
  );
}
