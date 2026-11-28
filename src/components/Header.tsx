import { useEffect, useState } from 'react';
import type { Filters } from '../../shared/types';

interface Props {
  filters: Filters;
  onChange: (f: Filters) => void;
  onSwitchProfile: () => void;
  onOpenFilters: () => void;
  onOpenSettings: () => void;
  showFilters: boolean;
}

export function Header({ filters, onChange, onSwitchProfile, onOpenFilters, onOpenSettings, showFilters }: Props) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const profile = filters.mode === 'familia' ? 'Família' : 'Casal';

  return (
    <header className={`topbar${scrolled ? ' solid' : ''}`}>
      <div className="topbar-row">
        <span className="brand">🍿 Filmes</span>
        <div className="topbar-actions">
          <button type="button" className="profile-pill" aria-label={`Trocar perfil (${profile})`} onClick={onSwitchProfile}>
            {profile} ▾
          </button>
          <button type="button" className="icon-btn" aria-label="Configurações" onClick={onOpenSettings}>⚙️</button>
        </div>
      </div>
      {showFilters && <div className="subnav">
        <button type="button" className="pill" aria-pressed={filters.soNossos}
          onClick={() => onChange({ ...filters, soNossos: !filters.soNossos })}>
          {filters.soNossos ? '✓ ' : ''}Só os nossos
        </button>
        <button type="button" className="pill" onClick={onOpenFilters}>Filtros ▾</button>
      </div>}
    </header>
  );
}
