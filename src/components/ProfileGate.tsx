import type { Mode } from '../../shared/types';

const PROFILES: { mode: Mode; label: string; emoji: string; color: string }[] = [
  { mode: 'familia', label: 'Família', emoji: '👨‍👩‍👧', color: 'var(--superficie-2)' },
  { mode: 'casal', label: 'Casal', emoji: '💑', color: 'var(--veludo-alto)' },
];

export function ProfileGate({ onChoose }: { onChoose: (mode: Mode) => void }) {
  return (
    <div className="gate">
      <h1>Quem vai assistir hoje?</h1>
      <div className="profiles">
        {PROFILES.map((p) => (
          <button key={p.mode} type="button" className="profile" aria-label={p.label} onClick={() => onChoose(p.mode)}>
            <span className="avatar" style={{ background: p.color }} aria-hidden="true">{p.emoji}</span>
            <span className="profile-name">{p.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
