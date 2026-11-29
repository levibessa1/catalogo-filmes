import { useEffect, useRef, useState } from 'react';
import { ApiError, login } from '../api';
import { IconEye, IconEyeOff } from './Icons';

function messageFor(e: unknown): string {
  const status = e instanceof ApiError ? e.status : undefined;
  if (status === 401) return 'E-mail ou senha incorretos.';
  if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (status === 502) return 'Não deu para entrar agora. Tente de novo em instantes.';
  if (status === 503) return 'O login ainda não foi configurado no servidor.';
  if (status === null) return 'Sem conexão. Tente de novo.';
  return 'Não deu para entrar. Tente de novo.';
}

export function LoginScreen({ notice, onSuccess }: { notice: string | null; onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  useEffect(() => { emailRef.current?.focus(); }, []);
  const ready = email.trim() !== '' && password !== '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    setError(null);
    try {
      await login(email.trim(), password);
      onSuccess();
    } catch (err) {
      setError(messageFor(err));
      setPassword('');
      setSending(false);
      passwordRef.current?.focus();
    }
  };

  return (
    <main className="gate">
      <h1>Catálogo de Filmes</h1>
      <form className="login" method="post" onSubmit={submit}>
        {notice && !error && <p role="status">{notice}</p>}
        <label className="field">
          E-mail
          <input
            type="email"
            autoComplete="username"
            ref={emailRef}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="field">
          <label htmlFor="login-password">Senha</label>
          <div className="password-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              // Visível, o campo vira texto: sem isso o teclado do celular corrige ou capitaliza a senha.
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              ref={passwordRef}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <IconEyeOff /> : <IconEye />}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="code-error">{error}</p>}
        <button type="submit" className="btn-primary" disabled={!ready || sending}>Entrar</button>
      </form>
    </main>
  );
}
