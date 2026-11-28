/** 5h–11h: Bom dia; 12h–17h: Boa tarde; 18h–4h (inclui a madrugada): Boa noite. */
export function greeting(d: Date): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}
