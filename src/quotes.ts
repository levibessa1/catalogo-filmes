/** Frases do letreiro do Casal: traduções livres de citações conhecidas. */
export interface Quote { text: string; author: string }

export const QUOTES: Quote[] = [
  { text: 'O cinema é a verdade 24 vezes por segundo.', author: 'Jean-Luc Godard' },
  { text: 'O drama é a vida com as partes chatas cortadas.', author: 'Alfred Hitchcock' },
  { text: 'Um filme é, ou deveria ser, mais como música do que como ficção.', author: 'Stanley Kubrick' },
  { text: 'Os filmes são uma máquina de gerar empatia.', author: 'Roger Ebert' },
  { text: 'Cinema é uma questão do que está dentro do quadro e do que fica fora.', author: 'Martin Scorsese' },
  { text: 'Nenhuma arte chega tão direto às emoções quanto o cinema.', author: 'Ingmar Bergman, adaptada' },
];

export function pickQuote(rand: () => number = Math.random): Quote {
  return QUOTES[Math.min(QUOTES.length - 1, Math.floor(rand() * QUOTES.length))];
}
