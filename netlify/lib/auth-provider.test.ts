import { describe, it, expect } from 'vitest';
import { memoryAuth } from './auth-provider';

const mk = () => memoryAuth({ 'a@b.c': 'certa-senha' });

describe('memoryAuth', () => {
  it('signIn devolve tokens; senha errada ou e-mail desconhecido dá null', async () => {
    const a = mk();
    const t = await a.signIn('a@b.c', 'certa-senha');
    expect(t?.accessToken).toBeTruthy();
    expect(t?.refreshToken).toBeTruthy();
    expect(await a.signIn('a@b.c', 'errada')).toBeNull();
    expect(await a.signIn('x@b.c', 'certa-senha')).toBeNull();
  });

  it('verify devolve o usuário; token desconhecido dá null', async () => {
    const a = mk();
    const t = (await a.signIn('a@b.c', 'certa-senha'))!;
    expect(await a.verify(t.accessToken)).toEqual({ id: 'u-a@b.c', email: 'a@b.c' });
    expect(await a.verify('lixo')).toBeNull();
  });

  it('refresh devolve tokens novos e o access antigo deixa de valer', async () => {
    const a = mk();
    const t = (await a.signIn('a@b.c', 'certa-senha'))!;
    const n = (await a.refresh(t.refreshToken))!;
    expect(n.accessToken).not.toBe(t.accessToken);
    expect(n.refreshToken).not.toBe(t.refreshToken);
    expect(await a.verify(t.accessToken)).toBeNull();
    expect(await a.verify(n.accessToken)).toEqual({ id: 'u-a@b.c', email: 'a@b.c' });
    expect(await a.refresh('lixo')).toBeNull();
  });

  it('refresh repetido com o mesmo refresh token devolve os MESMOS tokens (janela de reuso)', async () => {
    const a = mk();
    const t = (await a.signIn('a@b.c', 'certa-senha'))!;
    const [r1, r2] = await Promise.all([a.refresh(t.refreshToken), a.refresh(t.refreshToken)]);
    expect(r1).not.toBeNull();
    expect(r2).toEqual(r1);
    expect(await a.verify(t.accessToken)).toBeNull();
    expect(await a.verify(r1!.accessToken)).not.toBeNull();
  });

  it('changePassword troca a senha e devolve tokens novos', async () => {
    const a = mk();
    const r = await a.changePassword('a@b.c', 'certa-senha', 'nova-senha');
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(await a.verify(r.tokens.accessToken)).not.toBeNull();
    expect(await a.signIn('a@b.c', 'certa-senha')).toBeNull();
    expect(await a.signIn('a@b.c', 'nova-senha')).not.toBeNull();
  });

  it('changePassword classifica wrong-current, same e weak', async () => {
    const a = mk();
    expect(await a.changePassword('a@b.c', 'errada', 'nova-senha')).toEqual({ status: 'wrong-current' });
    expect(await a.changePassword('a@b.c', 'certa-senha', 'certa-senha')).toEqual({ status: 'same' });
    expect(await a.changePassword('a@b.c', 'certa-senha', 'curta')).toEqual({ status: 'weak' });
  });

  it("signOut 'others' revoga as outras sessões e mantém a atual", async () => {
    const a = mk();
    const s1 = (await a.signIn('a@b.c', 'certa-senha'))!;
    const s2 = (await a.signIn('a@b.c', 'certa-senha'))!;
    await a.signOut(s2.accessToken, 'others');
    expect(await a.refresh(s1.refreshToken)).toBeNull();
    expect(await a.verify(s1.accessToken)).toBeNull();
    expect(await a.verify(s2.accessToken)).not.toBeNull();
    expect(await a.refresh(s2.refreshToken)).not.toBeNull();
  });

  it("signOut 'local' revoga só a sessão atual", async () => {
    const a = mk();
    const s1 = (await a.signIn('a@b.c', 'certa-senha'))!;
    const s2 = (await a.signIn('a@b.c', 'certa-senha'))!;
    await a.signOut(s1.accessToken, 'local');
    expect(await a.verify(s1.accessToken)).toBeNull();
    expect(await a.refresh(s1.refreshToken)).toBeNull();
    expect(await a.verify(s2.accessToken)).not.toBeNull();
  });
});
