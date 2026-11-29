// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { fetchMeta } from './api';
import { AuthGate } from './AuthGate';
import { ProfileGate } from './components/ProfileGate';

const PASSWORD = 'senha-de-teste';
const EMAIL = 'ana@exemplo.com';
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
      const b = JSON.parse(init!.body as string);
      if (b.password !== PASSWORD || b.email !== EMAIL) {
        return Response.json({ error: 'E-mail ou senha incorretos', code: 'credentials' }, { status: 401 });
      }
      logged = true;
      return Response.json({ ok: true });
    }
    return logged ? Response.json({ ok: true, email: EMAIL }) : expired();
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mount = () => render(
  <StrictMode>
    <AuthGate><ProfileGate onChoose={() => undefined} /></AuthGate>
  </StrictMode>,
);
const field = () => screen.findByLabelText('Senha');
const emailField = () => screen.findByLabelText('E-mail');
const submit = async (password: string, email = EMAIL) => {
  fireEvent.change(await emailField(), { target: { value: email } });
  fireEvent.change(await field(), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));
};
const profiles = () => screen.findByRole('heading', { name: 'Quem vai assistir hoje?' });

test('sem sessão: campos de e-mail e senha, e nada do app', async () => {
  const { container } = mount();
  expect(await field()).toHaveAttribute('type', 'password');
  expect(await field()).toHaveAttribute('autocomplete', 'current-password');
  expect(await emailField()).toHaveAttribute('type', 'email');
  expect(await emailField()).toHaveAttribute('autocomplete', 'username');
  expect(container.querySelectorAll('input')).toHaveLength(2);
  expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
});

test('o olho mostra e esconde a senha, sem o teclado alterar o que foi digitado', async () => {
  mount();
  const input = await field();
  const toggle = screen.getByRole('button', { name: 'Mostrar senha' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(toggle);
  expect(input).toHaveAttribute('type', 'text');
  expect(input).toHaveAttribute('autocapitalize', 'none');
  expect(input).toHaveAttribute('autocorrect', 'off');
  expect(input).toHaveAttribute('spellcheck', 'false');
  const hide = screen.getByRole('button', { name: 'Esconder senha' });
  expect(hide).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(hide);
  expect(input).toHaveAttribute('type', 'password');
});

test('senha visível também entra', async () => {
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Mostrar senha' }));
  await submit(PASSWORD);
  await profiles();
});

test('senha certa leva à escolha entre Família e Casal', async () => {
  mount();
  await submit(PASSWORD);
  await profiles();
  expect(screen.getByRole('button', { name: 'Família' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Casal' })).toBeInTheDocument();
  expect(sent.find((s) => s.path === '/api/login')).toMatchObject({ method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
});

test('nem a senha nem o e-mail ficam guardados no navegador', async () => {
  mount();
  await submit(PASSWORD);
  await profiles();
  for (const secret of [PASSWORD, EMAIL]) {
    expect(JSON.stringify({ ...localStorage })).not.toContain(secret);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(secret);
  }
});

test('sessão válida pula o login', async () => {
  logged = true;
  mount();
  await profiles();
  expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
});

test('sem sessão (401) não mostra aviso nenhum', async () => {
  mount();
  await field();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test.each([
  ['502', () => new Response('x', { status: 502 })],
  ['503', () => Response.json({ error: 'Login não configurado' }, { status: 503 })],
  ['sem conexão', () => { throw new TypeError('offline'); }],
])('conferência da sessão falhou (%s): login com aviso', async (_n, answer) => {
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    new URL(String(input), 'http://localhost').pathname === '/api/session' && !init?.method ? answer() : real(input, init),
  ) as typeof fetch;
  mount();
  await field();
  expect(screen.getByRole('status')).toHaveTextContent('Não deu para conferir a sessão. Tente entrar de novo.');
});

test('recusa avisa, limpa só a senha, foca nela e continua no login', async () => {
  mount();
  await submit('errada');
  expect(await screen.findByRole('alert')).toHaveTextContent('Ingresso não reconhecido. Confira e tente de novo.');
  expect(await field()).toHaveValue('');
  expect(await emailField()).toHaveValue(EMAIL);
  expect(await field()).toHaveFocus();
  expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
});

test.each([
  [429, 'Bilheteria fechada por alguns minutos.'],
  [401, 'Não deu para entrar. Tente de novo.'],
  [502, 'Não deu para entrar agora. Tente de novo em instantes.'],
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

test('foco inicial no e-mail', async () => {
  mount();
  expect(await emailField()).toHaveFocus();
});

test('botão Entrar na sala só com e-mail e senha preenchidos', async () => {
  mount();
  await emailField();
  const btn = screen.getByRole('button', { name: 'Entrar na sala' });
  expect(btn).toBeDisabled();
  fireEvent.change(await emailField(), { target: { value: EMAIL } });
  expect(btn).toBeDisabled();
  fireEvent.change(await field(), { target: { value: 'x' } });
  expect(btn).toBeEnabled();
  fireEvent.change(await emailField(), { target: { value: '   ' } });
  expect(btn).toBeDisabled();
  fireEvent.change(await emailField(), { target: { value: '' } });
  expect(btn).toBeDisabled();
});

test('Sair volta ao login', async () => {
  logged = true;
  mount();
  await profiles();
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  await field();
  expect(sent.some((s) => s.method === 'DELETE' && s.path === '/api/session')).toBe(true);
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

test('ingresso: título, dados e enfeites escondidos do leitor de tela', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 10, 29, 21, 14));
  const { container } = mount();
  await field();
  expect(screen.getByRole('heading', { level: 1, name: 'Catálogo de Filmes' })).toBeInTheDocument();
  expect(screen.getByText('Ative seu ingresso')).toBeInTheDocument();
  expect(screen.getByText('Dom 29/11')).toBeInTheDocument();
  expect(screen.getByText('21:14')).toBeInTheDocument();
  expect(screen.getByText('Valor: 1 pipoca')).toBeInTheDocument();
  expect(screen.getByText('Fila: nenhuma')).toBeInTheDocument();
  expect(container.querySelector('.ingresso-serie')).toHaveAttribute('aria-hidden', 'true');
  expect(container.querySelector('.ingresso-serie')!.textContent).toMatch(/^Nº \d{6}$/);
  vi.useRealTimers();
});

test('a hora do ingresso avança na virada do minuto', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 10, 29, 21, 14, 50));
  mount();
  await field();
  expect(screen.getByText('21:14')).toBeInTheDocument();
  await act(async () => { vi.advanceTimersByTime(11_000); });
  expect(screen.getByText('21:15')).toBeInTheDocument();
  vi.useRealTimers();
});

test('enviando, o botão diz "Rasgando o canhoto…"', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    new URL(String(input), 'http://localhost').pathname === '/api/login' ? new Promise<Response>(() => {}) : real(input, init),
  ) as typeof fetch;
  mount();
  await submit(PASSWORD);
  expect(screen.getByRole('button', { name: 'Rasgando o canhoto…' })).toBeDisabled();
});

describe('com animação permitida', () => {
  beforeEach(() => { window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never; });
  // @ts-expect-error limpeza do mock: jsdom não tem matchMedia
  afterEach(() => { delete window.matchMedia; });

  test('depois do sucesso o botão continua desabilitado e não há segundo POST', async () => {
    const { container } = mount();
    await submit(PASSWORD);
    await waitFor(() => expect(container.querySelector('.ingresso')).toHaveAttribute('data-state', 'rasgando'));
    fireEvent.submit(container.querySelector('form')!);
    expect(sent.filter((s) => s.path === '/api/login')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Rasgando o canhoto…' })).toBeDisabled();
    expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
    fireEvent.animationEnd(container.querySelector('.ingresso-corpo')!);
    await profiles();
  });

  test('rasgo sem animationend: perfis aparecem em até 900ms', async () => {
    mount();
    await submit(PASSWORD);
    await profiles();
  });

  test('senha errada não rasga', async () => {
    const { container } = mount();
    await submit('errada');
    await screen.findByRole('alert');
    expect(container.querySelector('.ingresso')).not.toHaveAttribute('data-state', 'rasgando');
  });
});

test('aviso de sessão aparece dentro do ingresso', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    new URL(String(input), 'http://localhost').pathname === '/api/session' && !init?.method ? new Response('x', { status: 502 }) : real(input, init),
  ) as typeof fetch;
  const { container } = mount();
  await field();
  expect(container.querySelector('form.ingresso-corpo [role="status"]'))
    .toHaveTextContent('Não deu para conferir a sessão. Tente entrar de novo.');
});

test('ao voltar para a aba (ou da suspensão), a hora se atualiza na hora', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 10, 29, 21, 14, 50));
  mount();
  await field();
  expect(screen.getByText('21:14')).toBeInTheDocument();
  vi.setSystemTime(new Date(2026, 10, 29, 21, 20, 5));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getByText('21:20')).toBeInTheDocument();
  vi.useRealTimers();
});
