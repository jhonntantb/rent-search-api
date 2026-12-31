import type { Source } from './source.interface.js';
import { SOURCE_MOCK } from './mock.adapter.js';

// Elige las fuentes nombradas en ACTIVE_SOURCES ("mock" o "zonaprop,argenprop").
// Un valor vacío es válido: la API funciona sin traer avisos nuevos.
export function chooseSources(
  available: Source[],
  active: string,
  isProduction: boolean,
): Source[] {
  const names = new Set(
    active
      .split(',')
      .map((nombre) => nombre.trim().toLowerCase())
      .filter(Boolean),
  );

  if (isProduction && names.has(SOURCE_MOCK)) {
    throw new Error('ACTIVE_SOURCES no puede incluir "mock" en producción');
  }

  return [...names].map((name) => {
    const source = available.find((f) => f.name === name);
    if (!source) {
      const options = available.map((f) => f.name).join(', ');
      throw new Error(
        `ACTIVE_SOURCES no existe la fuente "${name}". Disponibles: ${options}`,
      );
    }
    return source;
  });
}
