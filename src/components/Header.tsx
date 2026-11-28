import { useEffect, useState } from 'react';
import type { Filters } from '../../shared/types';
import { greeting } from '../greeting';
import { IconChevronDown, IconSettings } from './Icons';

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
        <h1 className="greeting">{greeting(new Date())}</h1>
        <div className="topbar-actions">
          <button type="button" className="profile-pill" aria-label={`Trocar perfil (${profile})`} onClick={onSwitchProfile}>
            {profile} <IconChevronDown />
          </button>
          <button type="button" className="icon-btn" aria-label="Configurações" onClick={onOpenSettings}><IconSettings /></button>
        </div>
      </div>
      {showFilters && <div className="subnav">
        <button type="button" className="pill" aria-pressed={filters.soNossos}
          onClick={() => onChange({ ...filters, soNossos: !filters.soNossos })}>
          {filters.soNossos ? '✓ ' : ''}Só os nossos
        </button>
        <button type="button" className="pill" onClick={onOpenFilters}>Filtros <IconChevronDown /></button>
      </div>}
    </header>
  );
}
