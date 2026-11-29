import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError, checkSession, logout, onSessionExpired } from './api';
import { LoginScreen } from './components/LoginScreen';
import { LogoutContext } from './logoutContext';
import './styles.css';

type State = { status: 'checking' } | { status: 'in' } | { status: 'out'; notice: string | null };

/** Só monta o app com sessão válida. A conferência de verdade é do servidor, em cada chamada da API. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'checking' });

  useEffect(() => {
    let alive = true;
    checkSession().then(
      () => alive && setState({ status: 'in' }),
      (e) => {
        if (!alive) return;
        // 401 é só "sem sessão"; qualquer outra falha (502, 503, sem conexão) merece aviso.
        const noSession = e instanceof ApiError && e.status === 401;
        setState({ status: 'out', notice: noSession ? null : 'Não deu para conferir a sessão. Tente entrar de novo.' });
      },
    );
    return () => { alive = false; };
  }, []);

  useEffect(() => onSessionExpired(() => {
    setState((s) => (s.status === 'in' ? { status: 'out', notice: 'Sua sessão expirou. Entre de novo.' } : s));
  }), []);

  const leave = useCallback(async () => {
    await logout();
    setState({ status: 'out', notice: null });
  }, []);

  if (state.status === 'checking') return <p className="sr-only" role="status">Carregando…</p>;
  if (state.status === 'out') return <LoginScreen notice={state.notice} onSuccess={() => setState({ status: 'in' })} />;
  return <LogoutContext.Provider value={leave}>{children}</LogoutContext.Provider>;
}
