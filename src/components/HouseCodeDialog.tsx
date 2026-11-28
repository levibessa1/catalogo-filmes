import { useState } from 'react';

interface Props { wrong: boolean; onSubmit: (code: string) => void; onCancel: () => void }

export function HouseCodeDialog({ wrong, onSubmit, onCancel }: Props) {
  const [code, setCode] = useState('');
  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form
        className="sheet code-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Código da casa"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (code.trim()) onSubmit(code); }}
      >
        <button type="button" className="close" aria-label="Fechar" onClick={onCancel}>✕</button>
        <h2>Código da casa</h2>
        <label className="field">
          Código da casa
          <input type="password" autoComplete="off" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        {wrong && <p role="alert" className="code-error">Código incorreto. Tente de novo.</p>}
        <button type="submit" className="btn-primary" disabled={!code.trim()}>Salvar</button>
      </form>
    </div>
  );
}
