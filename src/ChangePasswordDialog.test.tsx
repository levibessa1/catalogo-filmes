// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ChangePasswordDialog } from './components/ChangePasswordDialog';

let respond: () => Response | Promise<Response>;
let calls: { path: string; method: string; body: string }[];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  respond = () => Response.json({ ok: true });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ path: String(input), method: init?.method ?? 'GET', body: String(init?.body ?? '') });
    return respond();
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Trocar senha</button>
      {open && <ChangePasswordDialog onClose={() => setOpen(false)} />}
    </>
  );
}
const mount = () => {
  render(<StrictMode><Host /></StrictMode>);
  const opener = screen.getByRole('button', { name: 'Trocar senha' });
  opener.focus(); // fireEvent.click não move o foco como um clique real
  fireEvent.click(opener);
};
const fill = (cur: string, next: string, conf: string) => {
  fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: cur } });
  fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: conf } });
};
const submitBtn = () => screen.getAllByRole('button', { name: 'Trocar senha' }).find((b) => (b as HTMLButtonElement).type === 'submit')!;

test('campos e atributos', () => {
  mount();
  const dlg = screen.getByRole('dialog', { name: 'Trocar senha' });
  expect(dlg).toBeTruthy();
  const cur = screen.getByLabelText('Senha atual') as HTMLInputElement;
  expect(cur.autocomplete).toBe('current-password');
  expect(cur.type).toBe('password');
  for (const l of ['Nova senha', 'Confirme a nova senha']) {
    const i = screen.getByLabelText(l) as HTMLInputElement;
    expect(i.autocomplete).toBe('new-password');
    expect(i.type).toBe('password');
  }
});

test('botão desabilitado com campo vazio', () => {
  mount();
  expect((submitBtn() as HTMLButtonElement).disabled).toBe(true);
  fill('senha-antiga', 'nova-senha-1', 'nova-senha-1');
  expect((submitBtn() as HTMLButtonElement).disabled).toBe(false);
});

test.each([
  ['senha-antiga', 'curta', 'curta', 'A nova senha precisa ter pelo menos 8 caracteres.'],
  ['senha-antiga', 'x'.repeat(73), 'x'.repeat(73), 'A nova senha pode ter no máximo 72 caracteres (letras acentuadas contam como 2).'],
  ['acentos: 37 × é = 74 bytes', 'é'.repeat(37), 'é'.repeat(37), 'A nova senha pode ter no máximo 72 caracteres (letras acentuadas contam como 2).'],
  ['senha-antiga', 'nova-senha-1', 'nova-senha-2', 'As senhas novas não são iguais.'],
  ['senha-antiga', 'senha-antiga', 'senha-antiga', 'A nova senha precisa ser diferente da atual.'],
])('validação no navegador: %s', (cur, next, conf, msg) => {
  mount();
  fill(cur, next, conf);
  fireEvent.click(submitBtn());
  expect(screen.getByText(msg)).toBeTruthy();
  expect(calls).toHaveLength(0);
});

test('36 letras acentuadas (72 bytes) passam na validação e vão ao servidor', async () => {
  mount();
  fill('senha-antiga', 'é'.repeat(36), 'é'.repeat(36));
  fireEvent.click(submitBtn());
  await screen.findByRole('status');
  expect(JSON.parse(calls[0].body).newPassword).toBe('é'.repeat(36));
});

test('sucesso envia JSON, mostra aviso, limpa campos e não guarda senha', async () => {
  mount();
  fill('senha-antiga', 'nova-senha-1', 'nova-senha-1');
  fireEvent.click(submitBtn());
  const status = await screen.findByRole('status');
  expect(status.textContent).toBe('Senha trocada. Os outros aparelhos vão precisar entrar de novo.');
  expect(calls[0]).toMatchObject({ path: '/api/password', method: 'POST' });
  expect(JSON.parse(calls[0].body)).toEqual({ currentPassword: 'senha-antiga', newPassword: 'nova-senha-1' });
  expect((screen.getByLabelText('Senha atual') as HTMLInputElement).value).toBe('');
  expect((screen.getByLabelText('Nova senha') as HTMLInputElement).value).toBe('');
  expect((screen.getByLabelText('Confirme a nova senha') as HTMLInputElement).value).toBe('');
  expect(localStorage.length + sessionStorage.length).toBe(0);
});

test.each([
  [() => Response.json({ error: 'Senha atual incorreta', code: 'current-password' }, { status: 401 }), 'Senha atual incorreta.'],
  [() => Response.json({ error: 'Nova senha fraca demais' }, { status: 400 }), 'Nova senha fraca demais'],
  [() => new Response('x', { status: 429 }), 'Muitas tentativas. Aguarde alguns minutos.'],
  [() => Response.json({ error: 'Não deu para trocar a senha agora' }, { status: 502 }), 'Não deu para trocar a senha agora'],
  [() => new Response('x', { status: 500 }), 'Não deu para trocar a senha. Tente de novo.'],
])('erro do servidor %#', async (r, msg) => {
  respond = r;
  mount();
  fill('senha-antiga', 'nova-senha-1', 'nova-senha-1');
  fireEvent.click(submitBtn());
  expect((await screen.findByRole('alert')).textContent).toBe(msg);
  expect((screen.getByLabelText('Nova senha') as HTMLInputElement).value).toBe('nova-senha-1');
});

test('sem conexão', async () => {
  globalThis.fetch = vi.fn(async () => { throw new TypeError('offline'); }) as typeof fetch;
  mount();
  fill('senha-antiga', 'nova-senha-1', 'nova-senha-1');
  fireEvent.click(submitBtn());
  expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão. Tente de novo.');
});

test('Esc fecha e devolve o foco ao botão', async () => {
  mount();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Senha atual')));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Trocar senha' }));
});

test('Tab prende o foco no diálogo', async () => {
  mount();
  const close = screen.getByRole('button', { name: 'Fechar' });
  close.focus();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
  expect(document.activeElement).not.toBe(close);
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
});
