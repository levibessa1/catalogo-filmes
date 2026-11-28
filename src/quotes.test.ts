import { pickQuote, QUOTES } from './quotes';

it('tem as 6 frases com autor', () => {
  expect(QUOTES).toHaveLength(6);
  expect(QUOTES[0]).toEqual({ text: 'O cinema é a verdade 24 vezes por segundo.', author: 'Jean-Luc Godard' });
  expect(QUOTES[5].author).toBe('Ingmar Bergman, adaptada');
});
it('pickQuote usa o sorteio', () => {
  expect(pickQuote(() => 0)).toBe(QUOTES[0]);
  expect(pickQuote(() => 0.999)).toBe(QUOTES[5]);
});
