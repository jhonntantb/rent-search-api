import { z } from 'zod';
import { toTextKey } from '../common/text.js';
import { INT_MAX, monedaSchema } from '../properties/properties.schema.js';
import type { PropertyCruda } from '../sources/source.interface.js';
import { createFingerprint } from './deduplicator.js';

type RawValue = string | number | null;

const webUrl = z.url({ protocol: /^https?$/ });
const requiredText = z.string().trim().min(1);

const normalizedListingSchema = z.object({
  idEnFuente: requiredText,
  urlOriginal: webUrl,
  titulo: requiredText,
  precio: z.number().int().positive().max(INT_MAX),
  moneda: monedaSchema,
  expensas: z.number().int().nullable(),
  ambientes: z.number().int().nullable(),
  m2: z.number().int().nullable(),
  direccion: requiredText,
  barrio: requiredText,
  barrioClave: z.string().min(1),
  ciudad: requiredText,
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  fotos: z.array(z.string()),
  fingerprint: z.string().nullable(),
});

export type NormalizedListing = z.output<typeof normalizedListingSchema>;

export class InvalidListingError extends Error {}

// Un dato opcional que no se entiende queda en null; si falta algo
// obligatorio (precio, moneda, dirección...) el aviso se descarta.
export function normalizeListing(raw: PropertyCruda): NormalizedListing {
  const ambientes = parseAmbientes(raw.ambientes);
  const ciudad = normalizeCiudad(raw.ciudad);
  const hasCoordinates =
    inRange(raw.lat, -90, 90) && inRange(raw.lng, -180, 180);

  const result = normalizedListingSchema.safeParse({
    idEnFuente: raw.idEnFuente,
    urlOriginal: raw.urlOriginal,
    titulo: collapseSpaces(raw.titulo),
    precio: parseNumber(raw.precio),
    moneda: parseMoneda(raw.moneda) ?? parseMoneda(raw.precio),
    expensas: parseExpensas(raw.expensas),
    ambientes,
    m2: parseM2(raw.m2),
    direccion: collapseSpaces(raw.direccion),
    barrio: collapseSpaces(raw.barrio),
    barrioClave: toTextKey(raw.barrio),
    ciudad,
    lat: hasCoordinates ? raw.lat : null,
    lng: hasCoordinates ? raw.lng : null,
    fotos: raw.fotos.filter((foto) => webUrl.safeParse(foto).success),
    fingerprint: createFingerprint(raw.direccion, ciudad, ambientes),
  });

  if (!result.success) {
    const fields = result.error.issues.map((i) => i.path.join('.'));
    throw new InvalidListingError(
      `campos inválidos: ${[...new Set(fields)].join(', ')}`,
    );
  }
  return result.data;
}

// Entiende el formato argentino: "$ 480.000", "1.250,50".
export function parseNumber(value: RawValue): number | null {
  if (value === null) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value) : null;
  }
  // "1,5 millones" o "500 mil": mejor descartarlo que guardar 2 o 500.
  if (/\d\s*(?:mil|m|k)(?:l[oó]n|lones)?\b/i.test(value)) return null;

  const amount = /\d[\d.,]*/.exec(value)?.[0].replace(/[.,]+$/, '');
  if (!amount) return null;
  const [, integer, decimals = '0'] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(amount)!;
  return Math.round(Number(`${integer.replace(/[.,]/g, '')}.${decimals}`));
}

export function parseMoneda(value: RawValue): 'ARS' | 'USD' | null {
  if (typeof value !== 'string') return null;
  if (/u\$[sd]|us\$|usd|d[oó]lar/i.test(value)) return 'USD';
  if (/\$|ars|peso/i.test(value)) return 'ARS';
  return null;
}

export function parseExpensas(value: RawValue): number | null {
  if (typeof value === 'string') {
    if (/sin expensas|no paga/i.test(value)) return 0;
    // El modelo guarda las expensas en pesos.
    if (parseMoneda(value) === 'USD') return null;
  }
  const amount = parseNumber(value);
  return inRange(amount, 0, INT_MAX) ? amount : null;
}

export function parseAmbientes(value: RawValue): number | null {
  if (typeof value === 'string') {
    if (/mono\s*amb/i.test(value)) return 1;
    const amount =
      /(?<![\d/.,])(\d{1,2})\s*amb/i.exec(value)?.[1] ??
      /^\s*(\d{1,2})\s*$/.exec(value)?.[1];
    return amount ? parseAmbientes(Number(amount)) : null;
  }
  return Number.isInteger(value) && inRange(value, 1, 20) ? value : null;
}

export function parseM2(value: RawValue): number | null {
  let rawValue = value;
  if (typeof value === 'string') {
    rawValue =
      /(\d[\d.,]*)\s*(?:m2|m²|mts|mt2|metros|m\b)/i.exec(value)?.[1] ??
      /^\s*(\d[\d.,]*)\s*$/.exec(value)?.[1] ??
      null;
  }
  const amount = parseNumber(rawValue);
  return inRange(amount, 1, 100_000) ? amount : null;
}

function normalizeCiudad(ciudad: string): string {
  return /^(?:caba|c a b a|capital federal|ciudad (?:autonoma )?de buenos aires)$/.test(
    toTextKey(ciudad),
  )
    ? 'CABA'
    : collapseSpaces(ciudad);
}

function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function inRange(value: RawValue, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}
