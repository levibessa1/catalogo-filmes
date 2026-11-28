import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Props {
  src: string | null;
  title?: string;
  /** Ainda não há o que projetar (filme ou detalhes a caminho). */
  loading: boolean;
  /** Clique na tela (atalho de mouse/toque; o teclado usa o botão "Mais informações"). */
  onActivate?: () => void;
}

/** Tempo máximo que uma imagem lenta segura o telão apagado; depois, título e dados aparecem sem ela. */
const WARMUP_CAP_MS = 8000;

/** Telão do Casal: aquece enquanto espera a imagem e acende quando ela chega. */
export function Screen({ src, title, loading, onActivate }: Props) {
  // Imagem que já disparou onLoad/onError; outra `src` volta a aquecer sozinha.
  const [settled, setSettled] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  // Imagem que passou do limite de espera sem chegar.
  const [stalled, setStalled] = useState<string | null>(null);
  // Já estava no cache ao montar/trocar: acende sem animação.
  const [instant, setInstant] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const done = !!(src && el && el.complete && el.naturalWidth > 0);
    setInstant(done);
    if (done) setSettled(src);
  }, [src]);

  // Imagem que se sabe quebrada conta como resolvida (não há <img> para disparar eventos).
  const imageWaiting = src !== null && settled !== src && broken !== src;

  useEffect(() => {
    if (!imageWaiting) return;
    const t = setTimeout(() => setStalled(src), WARMUP_CAP_MS);
    return () => clearTimeout(t);
  }, [src, imageWaiting]);

  const warming = loading || (imageWaiting && stalled !== src);
  const finish = () => setSettled(src);

  return (
    <div className={`tela${instant ? ' ja' : ''}${onActivate ? ' clicavel' : ''}`} data-state={warming ? 'aquecendo' : 'pronto'}
      onClick={onActivate}>
      <div className="tela-imagem">
        {src && broken !== src && (
          <img ref={ref} className={settled === src ? 'tela-img carregada' : 'tela-img'} alt="" src={src} onLoad={finish}
            onError={() => { setBroken(src); finish(); }} />
        )}
      </div>
      {title && <h2 className="tela-titulo">{title}</h2>}
      {/* Sempre montado: leitores de tela anunciam quando o texto muda. */}
      <span className="tela-msg" role="status">{warming ? 'Preparando a sessão…' : ''}</span>
    </div>
  );
}
