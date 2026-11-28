import type { Quote } from '../quotes';

/** Letreiro de fachada de cinema, só no Casal: frase parada, autor numa linha menor. */
export function Marquee({ quote }: { quote: Quote }) {
  return (
    <figure className="marquee" aria-label="Letreiro">
      <blockquote>{quote.text}</blockquote>
      <figcaption>{quote.author}</figcaption>
    </figure>
  );
}
