import { useLayoutEffect, type RefObject } from 'react';

/** Mede a altura de `ref` e a escreve em px na variável CSS `name` do <html>, acompanhando mudanças de tamanho. */
export function useCssHeightVar(ref: RefObject<HTMLElement | null>, name: string): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement.style;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (Number.isFinite(h)) root.setProperty(name, `${h}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, name]);
}
