import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { checkSession, logout, onSessionExpired } from './api';
import { LoginScreen } from './components/LoginScreen';
import { clearHouseCode } from './houseCode';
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
      () => alive && setState({ status: 'out', notice: null }),
    );
    return () => { alive = false; };
  }, []);

  useEffect(() => onSessionExpired(() => {
    setState((s) => (s.status === 'in' ? { status: 'out', notice: 'Sua sessão expirou. Entre de novo.' } : s));
  }), []);

  const leave = useCallback(async () => {
    await logout();
    clearHouseCode(); // aparelho compartilhado: quem entrar depois digita o código de novo
    setState({ status: 'out', notice: null });
  }, []);

  if (state.status === 'checking') return <p className="sr-only" role="status">Carregando…</p>;
  if (state.status === 'out') return <LoginScreen notice={state.notice} onSuccess={() => setState({ status: 'in' })} />;
  return <LogoutContext.Provider value={leave}>{children}</LogoutContext.Provider>;
}
