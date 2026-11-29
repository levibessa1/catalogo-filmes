import { ApiError } from './api';

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const dois = (n: number) => String(n).padStart(2, '0');

/** "Dom 29/11": dia da semana abreviado e dd/mm, no fuso do aparelho. */
export function ticketDate(d: Date): string {
  return `${DIAS[d.getDay()]} ${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
}

/** "21:14", 24h. */
export function ticketTime(d: Date): string {
  return `${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/** Número de série de enfeite, diferente a cada visita: "Nº 000291". */
export function ticketSerial(random: () => number = Math.random): string {
  return `Nº ${String(Math.floor(random() * 1_000_000)).padStart(6, '0')}`;
}

export function loginMessage(e: unknown): string {
  const status = e instanceof ApiError ? e.status : undefined;
  // Só o nosso servidor marca a recusa; um 401 do Netlify (site privado) não é senha errada.
  if (status === 401 && e instanceof ApiError && e.code === 'credentials') return 'Ingresso não reconhecido. Confira e tente de novo.';
  if (status === 429) return 'Bilheteria fechada por alguns minutos.';
  if (status === 502) return 'Não deu para entrar agora. Tente de novo em instantes.';
  if (status === 503) return 'O login ainda não foi configurado no servidor.';
  if (status === null) return 'Sem conexão. Tente de novo.';
  return 'Não deu para entrar. Tente de novo.';
}
