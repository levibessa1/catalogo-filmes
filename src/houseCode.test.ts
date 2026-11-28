// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearHouseCode, loadHouseCode, saveHouseCode } from './houseCode';

beforeEach(() => localStorage.clear());

describe('houseCode', () => {
  it('salva com trim', () => {
    saveHouseCode(' lareira42 ');
    expect(loadHouseCode()).toBe('lareira42');
    expect(localStorage.getItem('catalogo-filmes:house-code')).toBe('lareira42');
  });
  it('ignora texto vazio', () => {
    saveHouseCode('  ');
    expect(loadHouseCode()).toBeNull();
  });
  it('clear remove', () => {
    saveHouseCode('abc');
    clearHouseCode();
    expect(loadHouseCode()).toBeNull();
  });
});
