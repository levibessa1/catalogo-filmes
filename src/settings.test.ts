// @vitest-environment jsdom
import { afterEach, vi } from 'vitest';
import { DEFAULT_FILTERS } from '../shared/config';
import { loadSettings, saveSettings } from './settings';

const KEY = 'catalogo-filmes:settings';
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

test('JSON corrompido => padrões', () => {
  localStorage.setItem(KEY, '{quebrado');
  expect(loadSettings()).toEqual(DEFAULT_FILTERS);
});

test('getItem lançando => padrões', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
  expect(loadSettings()).toEqual(DEFAULT_FILTERS);
});

test('setItem lançando não lança', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cheio'); });
  expect(() => saveSettings(DEFAULT_FILTERS)).not.toThrow();
});

test('salvo parcial mescla com padrões', () => {
  localStorage.setItem(KEY, JSON.stringify({ mode: 'casal' }));
  expect(loadSettings()).toEqual({ ...DEFAULT_FILTERS, mode: 'casal' });
});

test('salvo com valor inválido => padrões', () => {
  localStorage.setItem(KEY, JSON.stringify({ mode: 'festa', familyAgeLimit: '99' }));
  expect(loadSettings()).toEqual(DEFAULT_FILTERS);
});

test('save + load ida e volta', () => {
  const f = { ...DEFAULT_FILTERS, soNossos: false, genreIds: [16] };
  saveSettings(f);
  expect(loadSettings()).toEqual(f);
});

test('idade da Família é sempre 10, mesmo com 12 salvo no aparelho', () => {
  localStorage.setItem(KEY, JSON.stringify({ mode: 'familia', familyAgeLimit: '12' }));
  expect(loadSettings().familyAgeLimit).toBe('10');
});
