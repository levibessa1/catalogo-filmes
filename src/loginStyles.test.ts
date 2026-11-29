import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// O jsdom não aplica media queries nem @property, então estas regras do ingresso são conferidas no próprio CSS.
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');

test('senha do ingresso não corre por baixo do olho', () => {
  expect(css).toMatch(/\.ingresso \.password-wrap input \{[^}]*padding-right: 52px/);
  expect(css.indexOf('.ingresso .password-wrap input')).toBeGreaterThan(css.indexOf('.ingresso-campo input {'));
});

test('com "reduzir movimento" o reflexo do título fica parado', () => {
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.gate \.ingresso-nome \{ --brilho: 100%; \} \}/);
});

test('sem @property o título não some: --brilho sempre com valor reserva', () => {
  expect(css).not.toMatch(/var\(--brilho\)/);
  expect(css.match(/var\(--brilho, 100%\)/g)).toHaveLength(2);
});
