// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { useLanterna } from './useLanterna';

function Box() {
  const r = useRef<HTMLDivElement>(null);
  useLanterna(r);
  return <div data-testid="b" ref={r} />;
}

const move = (clientX: number, clientY: number) => fireEvent(window, new MouseEvent('pointermove', { clientX, clientY }));

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 1; });
  window.innerWidth = 1000;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // @ts-expect-error limpeza do mock: jsdom não tem matchMedia
  delete window.matchMedia;
});

test('com mouse: grava posição, brilho e marca ativa', () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
  render(<Box />);
  move(250, 120);
  const b = screen.getByTestId('b');
  expect(b.style.getPropertyValue('--luz-x')).toBe('250px');
  expect(b.style.getPropertyValue('--luz-y')).toBe('120px');
  expect(b.style.getPropertyValue('--brilho')).toBe('75.0%');
  expect(b).toHaveAttribute('data-lanterna', 'ativa');
  fireEvent.mouseOut(document, { relatedTarget: null });
  expect(b).not.toHaveAttribute('data-lanterna');
});

test('sem mouse (celular): não faz nada', () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never;
  render(<Box />);
  move(250, 120);
  expect(screen.getByTestId('b').style.getPropertyValue('--luz-x')).toBe('');
  expect(screen.getByTestId('b')).not.toHaveAttribute('data-lanterna');
});

test('sem matchMedia: não faz nada', () => {
  render(<Box />);
  move(250, 120);
  expect(screen.getByTestId('b').style.getPropertyValue('--luz-x')).toBe('');
});
