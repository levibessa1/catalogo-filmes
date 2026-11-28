import { afterEach } from 'vitest';
import { checkHouseCode, houseCodeConfigured } from './house-code';

const req = (code?: string) => new Request('http://localhost/api/favorites', { headers: code === undefined ? {} : { 'X-House-Code': code } });

afterEach(() => { delete process.env.HOUSE_CODE; });

describe('código da casa', () => {
  test('sem HOUSE_CODE no servidor: não configurado e "missing"', () => {
    delete process.env.HOUSE_CODE;
    expect(houseCodeConfigured()).toBe(false);
    expect(checkHouseCode(req('qualquer'))).toBe('missing');
  });

  test('com HOUSE_CODE: ok, wrong e wrong sem cabeçalho', () => {
    process.env.HOUSE_CODE = 'lareira42';
    expect(houseCodeConfigured()).toBe(true);
    expect(checkHouseCode(req('lareira42'))).toBe('ok');
    expect(checkHouseCode(req('lareira4'))).toBe('wrong');
    expect(checkHouseCode(req())).toBe('wrong');
  });
});
