import { useEffect, useRef, useState } from 'react';

interface Props { wrong: boolean; onSubmit: (code: string) => void; onCancel: () => void }

export function HouseCodeDialog({ wrong, onSubmit, onCancel }: Props) {
  const [code, setCode] = useState('');
  const ref = useRef<HTMLFormElement>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const [previous] = useState(() => document.activeElement as HTMLElement | null);
  // Foca o campo no efeito (e não só por autoFocus): no StrictMode o ciclo
  // montar -> limpar -> montar devolve o foco ao campo depois da restauração.
  useEffect(() => {
    inputRef.current?.focus();
    return () => previous?.focus?.();
  }, [previous]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onCancel(); return; }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !ref.current.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !ref.current.contains(active))) { e.preventDefault(); first.focus(); }
  };
  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form
        ref={ref}
        onKeyDown={onKeyDown}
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
          <input type="password" autoComplete="off" ref={inputRef} value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        {wrong && <p role="alert" className="code-error">Código incorreto. Tente de novo.</p>}
        <button type="submit" className="btn-primary" disabled={!code.trim()}>Salvar</button>
      </form>
    </div>
  );
}
