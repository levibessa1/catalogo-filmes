import type { ReactNode } from 'react';
import { IconCompass, IconHeart } from './Icons';

export type View = 'descobrir' | 'favoritos';

interface Props { view: View; onChange: (v: View) => void }

export function BottomNav({ view, onChange }: Props) {
  const item = (v: View, icon: ReactNode, label: string) => (
    <button type="button" className="bottom-nav-item" aria-current={view === v ? 'page' : undefined} onClick={() => onChange(v)}>
      {icon} {label}
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label="Navegação">
      {item('descobrir', <IconCompass />, 'Descobrir')}
      {item('favoritos', <IconHeart />, 'Favoritos')}
    </nav>
  );
}
