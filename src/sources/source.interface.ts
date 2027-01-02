// Aviso tal como lo publica la fuente, sin interpretar: "2 amb", "U$S 850"...
// El normalizador lo convierte al modelo.
export interface PropertyCruda {
  idEnFuente: string;
  urlOriginal: string;
  titulo: string;
  precio: string | number;
  moneda: string | null;
  expensas: string | number | null;
  ambientes: string | number | null;
  m2: string | number | null;
  direccion: string;
  barrio: string;
  ciudad: string;
  lat: number | null;
  lng: number | null;
  fotos: string[];
}

export interface Source {
  // Se guarda en Listing.fuente: no cambiarlo una vez que hay datos.
  readonly name: string;
  search(): Promise<PropertyCruda[]>;
}

// Token de Nest para inyectar las fuentes activas (Fuente[]).
export const SOURCES = Symbol('SOURCES');
