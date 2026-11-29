import { useEffect, type RefObject } from 'react';

/**
 * A lanterna do lanterninha: com mouse, passa a posição do ponteiro para o CSS do elemento
 * (`--luz-x`, `--luz-y` e `--brilho`, o reflexo do título) e marca `data-lanterna="ativa"`.
 * Sem mouse (celular), não faz nada: a luz fica parada pelo CSS.
 */
export function useLanterna(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches !== true) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      el.style.setProperty('--luz-x', `${x}px`);
      el.style.setProperty('--luz-y', `${y}px`);
      el.style.setProperty('--brilho', `${(100 - (x / window.innerWidth) * 100).toFixed(1)}%`);
      el.dataset.lanterna = 'ativa';
    };
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onOut = (e: MouseEvent) => {
      if (e.relatedTarget === null) delete ref.current?.dataset.lanterna;
    };
    window.addEventListener('pointermove', onMove);
    document.addEventListener('mouseout', onOut);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseout', onOut);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}
