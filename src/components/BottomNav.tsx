export type View = 'descobrir' | 'favoritos';

interface Props { view: View; onChange: (v: View) => void }

export function BottomNav({ view, onChange }: Props) {
  const item = (v: View, icon: string, label: string) => (
    <button type="button" className="bottom-nav-item" aria-current={view === v ? 'page' : undefined} onClick={() => onChange(v)}>
      <span aria-hidden="true">{icon}</span> {label}
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label="Navegação">
      {item('descobrir', '◉', 'Descobrir')}
      {item('favoritos', '♡', 'Favoritos')}
    </nav>
  );
}
