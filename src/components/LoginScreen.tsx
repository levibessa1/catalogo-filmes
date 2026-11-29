import { useEffect, useRef, useState } from 'react';
import { login } from '../api';
import { loginMessage, ticketDate, ticketSerial, ticketTime } from '../ticket';
import { useLanterna } from '../useLanterna';
import { IconEye, IconEyeOff } from './Icons';

/** Tempo máximo esperando o canhoto cair antes de abrir os perfis (a animação dura 700ms). */
const RASGO_MAX_MS = 900;
const MICRO = 'Catálogo de Filmes · Admite um · '.repeat(4);

/**
 * A hora do aparelho, atualizada na virada de cada minuto. Cada passo reagenda para a próxima virada
 * (sem acumular atraso) e, ao voltar para a aba ou da suspensão, atualiza na hora.
 */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      clearTimeout(timer);
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  return now;
}

/** Sem matchMedia (jsdom) ou com "reduzir movimento", o canhoto não cai: entra direto. */
const canAnimate = () => window.matchMedia?.('(prefers-reduced-motion: no-preference)')?.matches === true;

function Canto({ className }: { className: string }) {
  return (
    <span className={`ingresso-canto ${className}`} aria-hidden="true">
      <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1"><path d="M1 21V1h20" /><path d="M5 17V5h12" /><path d="M1 1l6 6" /></svg>
    </span>
  );
}

export function LoginScreen({ notice, onSuccess }: { notice: string | null; onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const [tearing, setTearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serial] = useState(() => ticketSerial());
  const now = useNow();
  const entrada = useRef<HTMLElement>(null);
  useLanterna(entrada);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const entered = useRef(false);
  const fallback = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { emailRef.current?.focus(); }, []);
  useEffect(() => () => clearTimeout(fallback.current), []);
  const ready = email.trim() !== '' && password !== '';

  const enter = () => {
    if (entered.current) return;
    entered.current = true;
    clearTimeout(fallback.current);
    onSuccess();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(loginMessage(err));
      setPassword('');
      setSending(false);
      passwordRef.current?.focus();
      return;
    }
    if (!canAnimate()) { enter(); return; }
    setTearing(true);
    fallback.current = setTimeout(enter, RASGO_MAX_MS);
  };

  return (
    <main className="gate entrada" ref={entrada}>
      <div className="entrada-luz" aria-hidden="true" />
      <div className="ingresso" data-state={tearing ? 'rasgando' : undefined}>
        <div className="ingresso-parte ingresso-topo">
          <Canto className="a" />
          <Canto className="b" />
          <p className="ingresso-adm">Ative seu ingresso</p>
          <h1 className="ingresso-nome">Catálogo <span>de Filmes</span></h1>
          <dl className="ingresso-dados">
            <div><dt>Data</dt><dd>{ticketDate(now)}</dd></div>
            <div><dt>Poltrona</dt><dd>C</dd></div>
            <div><dt>Hora</dt><dd>{ticketTime(now)}</dd></div>
          </dl>
        </div>
        <div className="ingresso-picote" aria-hidden="true" />
        <form
          className="ingresso-parte ingresso-corpo"
          method="post"
          onSubmit={submit}
          onAnimationEnd={(e) => { if (tearing && e.target === e.currentTarget) enter(); }}
        >
          {notice && !error && <p role="status" className="ingresso-aviso">{notice}</p>}
          <label className="ingresso-campo">
            E-mail
            <input
              type="email"
              autoComplete="username"
              ref={emailRef}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="ingresso-campo">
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
          {error && <p role="alert" className="ingresso-erro">{error}</p>}
          <button type="submit" className="ingresso-carimbo" disabled={!ready || sending}>
            {sending ? 'Rasgando o canhoto…' : 'Entrar na sala'}
          </button>
          <div className="ingresso-rodape">
            <span>Valor: 1 pipoca</span>
            <span>Fila: nenhuma</span>
            <span className="ingresso-serie" aria-hidden="true">{serial}</span>
          </div>
          <p className="ingresso-micro" aria-hidden="true">{MICRO}</p>
          <Canto className="c" />
          <Canto className="d" />
        </form>
      </div>
    </main>
  );
}
