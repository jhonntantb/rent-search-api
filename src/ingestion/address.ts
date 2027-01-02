import { toTextKey } from '../common/text.js';

export interface Address {
  street: string;
  number: number;
  unit: string | null;
}

const ABBREVIATIONS: Record<string, string> = {
  avda: 'av',
  avenida: 'av',
  diag: 'diagonal',
  gral: 'general',
  cnel: 'coronel',
  pte: 'presidente',
  dr: 'doctor',
  sta: 'santa',
  sto: 'santo',
};

// Devuelve null si no hay altura exacta ("Gorriti al 4500", "Calle 50 entre a y b").
export function parseAddress(text: string): Address | null {
  const clean = toTextKey(text)
    .split(' ')
    .map((word) => ABBREVIATIONS[word] ?? word)
    .join(' ')
    .replace(/ (?:n|nro|numero|altura)(?= \d)/, '');

  // Calles con número, como en La Plata: "Calle 50 780".
  const isNumbered = /^(?:calle|av|diagonal) \d{1,3}(?! de\b)\b/.test(clean);
  const match = isNumbered
    ? /^((?:calle|av|diagonal) \d{1,3}) (\d{1,5})\b(.*)$/.exec(clean)
    : /^(.*?[a-z].*?) (\d{1,5})\b(?! de\b)(.*)$/.exec(clean);
  if (!match) return null;

  const [, street, number, rest] = match;
  const isApproximate =
    street.endsWith(' al') || /^ (?:[ay] )?\d{3,}/.test(rest);
  if (isApproximate || Number(number) === 0) return null;

  return {
    street: street.replace(/^(?:av|calle) /, ''),
    number: Number(number),
    unit: parseUnit(rest),
  };
}

// "Piso 3 Dto B", "3° B" y "3B" dan "3b".
function parseUnit(rest: string): string | null {
  const clean = rest
    .replace(/\b(?:piso|dto|depto|departamento|unidad|uf)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const match = /^(pb|\d{1,2}) ?([a-z]|\d{1,2})?(?= |$)/.exec(clean);
  return match ? match[1] + (match[2] ?? '') : null;
}
