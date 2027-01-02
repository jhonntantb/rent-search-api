// Contrato público de la API. Este archivo solo depende de Zod,
// para poder compartirlo con el front.
import { z } from 'zod';

export const INT_MAX = 2_147_483_647; // límite de las columnas Int en Postgres

export const monedaSchema = z.enum(['ARS', 'USD']);

export const ordenSchema = z.enum(['recientes', 'precio', '-precio']);

const fechaSchema = z.codec(z.iso.datetime(), z.date(), {
  decode: (iso) => new Date(iso),
  encode: (fecha) => fecha.toISOString(),
});

export const searchPropertiesSchema = z
  .object({
    barrio: z.string().trim().min(1).max(100).optional(),
    precioMax: z.coerce.number().int().positive().max(INT_MAX).optional(),
    ambientes: z.coerce.number().int().positive().max(20).optional(),
    moneda: monedaSchema.optional(),
    orden: ordenSchema.default('recientes'),
    pagina: z.coerce.number().int().positive().max(10_000).default(1),
    porPagina: z.coerce.number().int().positive().max(100).default(20),
  })
  .superRefine(({ moneda, precioMax, orden }, ctx) => {
    const usaPrecio = precioMax !== undefined || orden !== 'recientes';
    if (usaPrecio && !moneda) {
      ctx.addIssue({
        code: 'custom',
        path: ['moneda'],
        message: 'Indicá moneda (ARS o USD) para filtrar u ordenar por precio',
      });
    }
  });

export const listingSchema = z.object({
  fuente: z.string(),
  urlOriginal: z.string(),
  precio: z.number().int(),
  moneda: monedaSchema,
  expensas: z.number().int().nullable(),
});

export const propertySchema = z.object({
  id: z.string(),
  titulo: z.string(),
  precio: z.number().int(),
  moneda: monedaSchema,
  expensas: z.number().int().nullable(),
  ambientes: z.number().int().nullable(),
  m2: z.number().int().nullable(),
  direccion: z.string(),
  barrio: z.string(),
  ciudad: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  fotos: z.array(z.string()),
  listings: z.array(listingSchema),
  actualizadoEn: fechaSchema,
});

export const propertiesPageSchema = z.object({
  items: z.array(propertySchema),
  total: z.number().int().nonnegative(),
  pagina: z.number().int().positive(),
  porPagina: z.number().int().positive(),
  totalPaginas: z.number().int().nonnegative(),
});

export const barrioSchema = z.object({
  nombre: z.string(),
  cantidad: z.number().int().positive(), // deptos activos
});

export type SearchProperties = z.output<typeof searchPropertiesSchema>;
export type Property = z.output<typeof propertySchema>;
export type PropertiesPage = z.output<typeof propertiesPageSchema>;
export type Barrio = z.output<typeof barrioSchema>;
