import { useContext, useState } from 'react';
import type { Mode } from '../../shared/types';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { LogoutContext } from '../logoutContext';
import fotoCasal from '../assets/perfis/casal.jpg';
import fotoFamilia from '../assets/perfis/familia.jpg';

const PROFILES: { mode: Mode; label: string; photo: string; color: string }[] = [
  { mode: 'familia', label: 'Família', photo: fotoFamilia, color: 'var(--superficie-2)' },
  { mode: 'casal', label: 'Casal', photo: fotoCasal, color: 'var(--veludo-alto)' },
];

export function ProfileGate({ onChoose }: { onChoose: (mode: Mode) => void }) {
  const logout = useContext(LogoutContext);
  const [failed, setFailed] = useState(false);
  const [changing, setChanging] = useState(false);
  const leave = () => {
    setFailed(false);
    logout!().catch(() => setFailed(true));
  };

  return (
    <div className="gate">
      <h1>Quem vai assistir hoje?</h1>
      <div className="profiles">
        {PROFILES.map((p) => (
          <button key={p.mode} type="button" className="profile" aria-label={p.label} onClick={() => onChoose(p.mode)}>
            <span className="avatar" style={{ background: p.color }} aria-hidden="true">
              <img src={p.photo} alt="" width={400} height={400} decoding="async" />
            </span>
            <span className="profile-name">{p.label}</span>
          </button>
        ))}
      </div>
      {logout && (
        <div className="gate-exit">
          <button type="button" className="link-btn" onClick={() => setChanging(true)}>Trocar senha</button>
          <button type="button" className="link-btn" onClick={leave}>Sair</button>
          {failed && <p role="alert" className="code-error">Não deu para sair. Tente de novo.</p>}
        </div>
      )}
      {changing && <ChangePasswordDialog onClose={() => setChanging(false)} />}
    </div>
  );
}
