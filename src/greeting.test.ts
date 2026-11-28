import { greeting } from './greeting';

const at = (h: number, m = 0) => new Date(2026, 10, 27, h, m);

test('faixas do cumprimento', () => {
  expect(greeting(at(4))).toBe('Boa noite');
  expect(greeting(at(0))).toBe('Boa noite');
  expect(greeting(at(5))).toBe('Bom dia');
  expect(greeting(at(11, 59))).toBe('Bom dia');
  expect(greeting(at(12))).toBe('Boa tarde');
  expect(greeting(at(17, 59))).toBe('Boa tarde');
  expect(greeting(at(18))).toBe('Boa noite');
  expect(greeting(at(23, 59))).toBe('Boa noite');
});
