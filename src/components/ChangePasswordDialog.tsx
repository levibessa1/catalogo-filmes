import { useEffect, useRef, useState } from 'react';
import { ApiError, changePassword } from '../api';

const SUCCESS = 'Senha trocada. Os outros aparelhos vão precisar entrar de novo.';

function validate(current: string, next: string, confirm: string): string | null {
  if (next.length < 8) return 'A nova senha precisa ter pelo menos 8 caracteres.';
  // O bcrypt do Supabase conta bytes UTF-8: letra acentuada ocupa 2.
  if (new TextEncoder().encode(next).length > 72) return 'A nova senha pode ter no máximo 72 caracteres (letras acentuadas contam como 2).';
  if (next !== confirm) return 'As senhas novas não são iguais.';
  if (next === current) return 'A nova senha precisa ser diferente da atual.';
  return null;
}

function messageFor(e: unknown): string {
  if (!(e instanceof ApiError)) return 'Não deu para trocar a senha. Tente de novo.';
  if (e.status === null) return 'Sem conexão. Tente de novo.';
  if (e.status === 429) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (e.status === 401 && e.code === 'current-password') return 'Senha atual incorreta.';
  if (e.status === 400 || e.status === 502) return e.message;
  return 'Não deu para trocar a senha. Tente de novo.';
}

export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const [previous] = useState(() => document.activeElement as HTMLElement | null);

  // Foca o campo no efeito (e não só por autoFocus): no StrictMode o ciclo
  // montar -> limpar -> montar devolve o foco ao campo depois da restauração.
  useEffect(() => {
    mounted.current = true;
    inputRef.current?.focus();
    return () => { mounted.current = false; previous?.focus?.(); };
  }, [previous]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !ref.current.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !ref.current.contains(active))) { e.preventDefault(); first.focus(); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setDone(false);
    const problem = validate(current, next, confirm);
    if (problem) { setError(problem); return; }
    setError(null);
    setSending(true);
    try {
      await changePassword(current, next);
      if (!mounted.current) return;
      setCurrent(''); setNext(''); setConfirm('');
      setDone(true);
    } catch (err) {
      if (mounted.current) setError(messageFor(err));
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  const empty = !current || !next || !confirm;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={ref}
        onKeyDown={onKeyDown}
        className="sheet code-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Trocar senha"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <button type="button" className="close" aria-label="Fechar" onClick={onClose}>✕</button>
        <h2>Trocar senha</h2>
        <label className="field">
          Senha atual
          <input type="password" autoComplete="current-password" ref={inputRef} value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="field">
          Nova senha
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="field">
          Confirme a nova senha
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && <p role="alert" className="code-error">{error}</p>}
        {done && <p role="status">{SUCCESS}</p>}
        <button type="submit" className="btn-primary" disabled={sending || empty}>Trocar senha</button>
      </form>
    </div>
  );
}
