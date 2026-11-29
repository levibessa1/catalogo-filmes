import { useEffect, useRef, useState } from 'react';
import { ApiError, login } from '../api';

function messageFor(e: unknown): string {
  const status = e instanceof ApiError ? e.status : undefined;
  if (status === 401) return 'Senha incorreta.';
  if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (status === 503) return 'O login ainda não foi configurado no servidor.';
  if (status === null) return 'Sem conexão. Tente de novo.';
  return 'Não deu para entrar. Tente de novo.';
}

export function LoginScreen({ notice, onSuccess }: { notice: string | null; onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || sending) return;
    setSending(true);
    setError(null);
    try {
      await login(password);
      onSuccess();
    } catch (err) {
      setError(messageFor(err));
      setPassword('');
      setSending(false);
      inputRef.current?.focus();
    }
  };

  return (
    <main className="gate">
      <h1>Catálogo de Filmes</h1>
      <form className="login" method="post" onSubmit={submit}>
        {notice && !error && <p role="status">{notice}</p>}
        <label className="field">
          Senha
          <input
            type="password"
            autoComplete="current-password"
            ref={inputRef}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert" className="code-error">{error}</p>}
        <button type="submit" className="btn-primary" disabled={!password || sending}>Entrar</button>
      </form>
    </main>
  );
}
