import { useLayoutEffect, useRef, useState } from 'react';

interface Props {
  src: string | null;
  title?: string;
  /** Ainda não há o que projetar (filme ou detalhes a caminho). */
  loading: boolean;
}

/** Telão do Casal: aquece enquanto espera a imagem e acende quando ela chega. */
export function Screen({ src, title, loading }: Props) {
  // Imagem que já disparou onLoad/onError; outra `src` volta a aquecer sozinha.
  const [settled, setSettled] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  // Já estava no cache ao montar/trocar: acende sem animação.
  const [instant, setInstant] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const done = !!(src && el && el.complete && el.naturalWidth > 0);
    setInstant(done);
    if (done) setSettled(src);
  }, [src]);

  const warming = loading || (src !== null && settled !== src);
  const finish = () => setSettled(src);

  return (
    <div className={instant ? 'tela ja' : 'tela'} aria-busy={warming}>
      <div className="tela-imagem">
        {src && broken !== src && (
          <img ref={ref} className="tela-img" alt="" src={src} onLoad={finish}
            onError={() => { setBroken(src); finish(); }} />
        )}
      </div>
      {title && <h2 className="tela-titulo">{title}</h2>}
      {warming && <span className="tela-msg" role="status">Preparando a sessão…</span>}
    </div>
  );
}
