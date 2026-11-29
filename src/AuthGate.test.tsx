// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { fetchMeta } from './api';
import { AuthGate } from './AuthGate';
import { ProfileGate } from './components/ProfileGate';
import { loadHouseCode, saveHouseCode } from './houseCode';

const PASSWORD = 'senha-de-teste';
let logged: boolean;
let loginStatus: number | null; // null = comportamento normal
let logoutFails: boolean;
let sent: { method: string; path: string; body: string | null }[];

const expired = () => Response.json({ error: 'Entre com a senha para continuar', code: 'session' }, { status: 401 });

beforeEach(() => {
  localStorage.clear();
  logged = false;
  loginStatus = null;
  logoutFails = false;
  sent = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    const method = init?.method ?? 'GET';
    sent.push({ method, path, body: (init?.body as string) ?? null });
    if (path === '/api/session' && method === 'DELETE') {
      if (logoutFails) throw new TypeError('offline');
      logged = false;
      return Response.json({ ok: true });
    }
    if (path === '/api/login') {
      // O limite do Netlify não responde JSON.
      if (loginStatus) return new Response('x', { status: loginStatus });
      if (JSON.parse(init!.body as string).password !== PASSWORD) {
        return Response.json({ error: 'Senha incorreta' }, { status: 401 });
      }
      logged = true;
      return Response.json({ ok: true });
    }
    return logged ? Response.json({ ok: true }) : expired();
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mount = () => render(
  <StrictMode>
    <AuthGate><ProfileGate onChoose={() => undefined} /></AuthGate>
  </StrictMode>,
);
const field = () => screen.findByLabelText('Senha');
const submit = async (password: string) => {
  fireEvent.change(await field(), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};
const profiles = () => screen.findByRole('heading', { name: 'Quem vai assistir hoje?' });

test('sem sessão: só um campo, de senha, e nada do app', async () => {
  const { container } = mount();
  expect(await field()).toHaveAttribute('type', 'password');
  expect(container.querySelectorAll('input')).toHaveLength(1);
  expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
});

test('senha certa leva à escolha entre Família e Casal', async () => {
  mount();
  await submit(PASSWORD);
  await profiles();
  expect(screen.getByRole('button', { name: 'Família' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Casal' })).toBeInTheDocument();
  expect(sent.find((s) => s.path === '/api/login')).toMatchObject({ method: 'POST', body: JSON.stringify({ password: PASSWORD }) });
});

test('a senha não fica guardada no navegador', async () => {
  mount();
  await submit(PASSWORD);
  await profiles();
  expect(JSON.stringify({ ...localStorage })).not.toContain(PASSWORD);
  expect(JSON.stringify({ ...sessionStorage })).not.toContain(PASSWORD);
});

test('sessão válida pula o login', async () => {
  logged = true;
  mount();
  await profiles();
  expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
});

test('senha errada avisa, limpa o campo e continua no login', async () => {
  mount();
  await submit('errada');
  expect(await screen.findByRole('alert')).toHaveTextContent('Senha incorreta.');
  expect(await field()).toHaveValue('');
  expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
});

test.each([
  [429, 'Muitas tentativas. Aguarde alguns minutos.'],
  [503, 'O login ainda não foi configurado no servidor.'],
  [500, 'Não deu para entrar. Tente de novo.'],
])('erro %i do servidor → "%s"', async (status, message) => {
  loginStatus = status;
  mount();
  await submit(PASSWORD);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
});

test('sem conexão → avisa', async () => {
  mount();
  await field();
  globalThis.fetch = vi.fn(async () => { throw new TypeError('offline'); }) as typeof fetch;
  await submit(PASSWORD);
  expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão. Tente de novo.');
});

test('botão Entrar só com algo digitado', async () => {
  mount();
  await field();
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled();
});

test('Sair encerra a sessão, esquece o código da casa e volta ao login', async () => {
  logged = true;
  saveHouseCode('codigo-casa');
  mount();
  await profiles();
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  await field();
  expect(sent.some((s) => s.method === 'DELETE' && s.path === '/api/session')).toBe(true);
  expect(loadHouseCode()).toBeNull();
});

test('Sair sem conexão avisa e não finge que saiu', async () => {
  logged = true;
  logoutFails = true;
  mount();
  await profiles();
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para sair. Tente de novo.');
  expect(screen.getByRole('heading', { name: 'Quem vai assistir hoje?' })).toBeInTheDocument();
});

test('sessão que expira durante o uso volta ao login', async () => {
  logged = true;
  mount();
  await profiles();
  logged = false;
  await act(() => fetchMeta().catch(() => undefined));
  await waitFor(() => expect(screen.getByLabelText('Senha')).toBeInTheDocument());
  expect(screen.getByRole('status')).toHaveTextContent('Sua sessão expirou. Entre de novo.');
});

test('sem o AuthGate a tela de perfis não mostra Sair', () => {
  render(<ProfileGate onChoose={() => undefined} />);
  expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
});
