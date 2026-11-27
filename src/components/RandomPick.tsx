import type { MovieCard } from '../../shared/types';
import { MovieCardView } from './MovieCardView';

interface Props {
  pick: MovieCard | null;
  disabled: boolean;
  showHouseBadge: boolean;
  onPick: () => void;
  onOpen: (c: MovieCard) => void;
  onClose: () => void;
}

export function RandomPick({ pick, disabled, showHouseBadge, onPick, onOpen, onClose }: Props) {
  return (
    <>
      {pick && (
        <section className="pick" aria-label="Filme sorteado">
          <div className="pick-head">
            <strong>🎲 Que tal este?</strong>
            <button type="button" className="close" aria-label="Fechar sorteio" onClick={onClose}>✕</button>
          </div>
          <ul className="list"><MovieCardView card={pick} showHouseBadge={showHouseBadge} onOpen={onOpen} /></ul>
          <button type="button" className="secondary" onClick={onPick}>Sortear de novo</button>
        </section>
      )}
      <button type="button" className="fab" disabled={disabled} onClick={onPick}>🎲 Sorteia um pra gente</button>
    </>
  );
}
