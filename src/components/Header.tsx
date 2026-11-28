import { useEffect, useRef, useState } from 'react';
import type { Filters } from '../../shared/types';
import type { Quote } from '../quotes';
import { useCssHeightVar } from '../useCssHeightVar';
import { IconChevronDown, IconSettings } from './Icons';
import { Marquee } from './Marquee';

interface Props {
  filters: Filters;
  onChange: (f: Filters) => void;
  onSwitchProfile: () => void;
  onOpenFilters: () => void;
  onOpenSettings: () => void;
  showFilters: boolean;
  quote: Quote | null;
}

export function Header({ filters, onChange, onSwitchProfile, onOpenFilters, onOpenSettings, showFilters, quote }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  useCssHeightVar(headerRef, '--topbar-h');
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const profile = filters.mode === 'familia' ? 'Família' : 'Casal';

  return (
    <header ref={headerRef} className={`topbar${scrolled ? ' solid' : ''}`}>
      <h1 className="sr-only">Catálogo de Filmes</h1>
      <div className="topbar-row">
        <div className="topbar-filters">
          {showFilters && <>
            <button type="button" className="pill" aria-pressed={filters.soNossos}
              onClick={() => onChange({ ...filters, soNossos: !filters.soNossos })}>
              {filters.soNossos ? '✓ ' : ''}Só os nossos
            </button>
            <button type="button" className="pill" onClick={onOpenFilters}>Filtros <IconChevronDown /></button>
          </>}
        </div>
        {filters.mode === 'casal' && quote && <Marquee quote={quote} />}
        <div className="topbar-actions">
          <button type="button" className="profile-pill" aria-label={`Trocar perfil (${profile})`} onClick={onSwitchProfile}>
            {profile} <IconChevronDown />
          </button>
          <button type="button" className="icon-btn" aria-label="Configurações" onClick={onOpenSettings}><IconSettings /></button>
        </div>
      </div>
    </header>
  );
}
