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

test('preenchido pelo navegador e focado, o campo ainda mostra o sublinhado de foco', () => {
  expect(css).toMatch(/\.ingresso-campo input:-webkit-autofill:focus-visible \{[^}]*inset, 0 1\.5px 0 #6a1322/);
});

test('o foco do olho tem contraste sobre o creme (bordô, não latão)', () => {
  expect(css).toMatch(/\.ingresso \.password-toggle:focus-visible \{[^}]*outline-color: #6a1322/);
});

test('textos pequenos do ingresso com contraste de 4,5:1 (#7a521c, não #8a6226)', () => {
  for (const sel of ['.ingresso-dados dt {', '.ingresso-rodape {']) {
    const rule = css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)));
    expect(rule).toContain('#7a521c');
  }
});

test('o canhoto caindo ganha camada própria (will-change)', () => {
  expect(css).toMatch(/\.ingresso\[data-state='rasgando'\] \.ingresso-corpo \{[^}]*will-change: transform/);
});
