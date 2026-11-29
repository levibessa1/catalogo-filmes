import { ApiError } from './api';
import { loginMessage, ticketDate, ticketSerial, ticketTime } from './ticket';

test('ticketDate', () => {
  expect(ticketDate(new Date(2026, 10, 29, 21, 14))).toBe('Dom 29/11');
  expect(ticketDate(new Date(2026, 0, 3))).toBe('Sáb 03/01');
});

test('ticketTime', () => {
  expect(ticketTime(new Date(2026, 10, 29, 9, 5))).toBe('09:05');
  expect(ticketTime(new Date(2026, 10, 29, 21, 14))).toBe('21:14');
});

test('ticketSerial', () => {
  expect(ticketSerial(() => 0.000291)).toBe('Nº 000291');
  expect(ticketSerial(() => 0.9999999)).toBe('Nº 999999');
});

test.each([
  [new ApiError('x', 401, 'credentials'), 'Ingresso não reconhecido. Confira e tente de novo.'],
  [new ApiError('Erro 401', 401, null), 'Não deu para entrar. Tente de novo.'],
  [new ApiError('x', 429), 'Bilheteria fechada por alguns minutos.'],
  [new ApiError('x', 502), 'Não deu para entrar agora. Tente de novo em instantes.'],
  [new ApiError('x', 503), 'O login ainda não foi configurado no servidor.'],
  [new ApiError('x', null), 'Sem conexão. Tente de novo.'],
  [new ApiError('x', 500), 'Não deu para entrar. Tente de novo.'],
  [new Error('qualquer'), 'Não deu para entrar. Tente de novo.'],
])('loginMessage %#', (e, msg) => expect(loginMessage(e)).toBe(msg));
