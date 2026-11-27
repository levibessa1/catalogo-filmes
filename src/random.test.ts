import { pickRandom } from './random';

test('lista vazia => null', () => {
  expect(pickRandom([])).toBeNull();
});

test('um item => sempre ele', () => {
  for (let i = 0; i < 5; i++) expect(pickRandom(['a'])).toBe('a');
});

test('usa o rng informado', () => {
  expect(pickRandom(['a', 'b', 'c'], () => 0.99)).toBe('c');
  expect(pickRandom(['a', 'b', 'c'], () => 0)).toBe('a');
});
