import { toTextKey } from '../common/text.js';
import { parseAddress } from './address.js';

export interface Comparable {
  direccion: string;
  precio: number;
  moneda: string;
  m2: number | null;
}

// Agrupa candidatos a ser el mismo depto. Sin altura exacta o sin
// ambientes no hay fingerprint, y el aviso nunca se une a otro.
export function createFingerprint(
  direccion: string,
  ciudad: string,
  ambientes: number | null,
): string | null {
  const address = parseAddress(direccion);
  if (!address || ambientes === null) return null;
  return `${address.street} ${address.number}|${toTextKey(ciudad)}|${ambientes}`;
}

// Entre candidatos con el mismo fingerprint, elige el de precio más
// cercano. Ante la duda no une: es peor esconder un depto que repetirlo.
export function findDuplicate<T extends Comparable>(
  listing: Comparable,
  candidates: T[],
): T | null {
  const priceGap = (c: T) => Math.abs(c.precio - listing.precio);
  return (
    candidates
      .filter((candidate) => isSameProperty(listing, candidate))
      .sort((a, b) => priceGap(a) - priceGap(b))[0] ?? null
  );
}

function isSameProperty(a: Comparable, b: Comparable): boolean {
  const unitA = parseAddress(a.direccion)?.unit;
  const unitB = parseAddress(b.direccion)?.unit;
  if (unitA && unitB && unitA !== unitB) return false;

  return (
    a.moneda === b.moneda &&
    a.m2 !== null &&
    b.m2 !== null &&
    isClose(a.m2, b.m2) &&
    isClose(a.precio, b.precio)
  );
}

// Difieren menos de 10%.
function isClose(a: number, b: number): boolean {
  return Math.abs(a - b) * 10 < Math.max(a, b);
}
