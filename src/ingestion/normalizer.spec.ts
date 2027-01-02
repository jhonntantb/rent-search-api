import type { PropertyCruda } from '../sources/source.interface.js';
import {
  InvalidListingError,
  normalizeListing,
  parseAmbientes,
  parseExpensas,
  parseM2,
  parseMoneda,
  parseNumber,
} from './normalizer.js';

const raw: PropertyCruda = {
  idEnFuente: '1',
  urlOriginal: 'https://example.com/1',
  titulo: '  Depto   en Núñez ',
  precio: 'U$S 1.200',
  moneda: null,
  expensas: '$ 95.000',
  ambientes: '2 amb',
  m2: '45 m²',
  direccion: 'Av. Cabildo 2150, 3° B',
  barrio: ' Núñez ',
  ciudad: 'Capital Federal',
  lat: -34.5,
  lng: -58.4,
  fotos: ['https://example.com/1.jpg', 'javascript:alert(1)', ''],
};

describe('normalizeListing', () => {
  it('convierte un aviso crudo al modelo', () => {
    expect(normalizeListing(raw)).toEqual({
      idEnFuente: '1',
      urlOriginal: 'https://example.com/1',
      titulo: 'Depto en Núñez',
      precio: 1200,
      moneda: 'USD',
      expensas: 95_000,
      ambientes: 2,
      m2: 45,
      direccion: 'Av. Cabildo 2150, 3° B',
      barrio: 'Núñez',
      barrioClave: 'nunez',
      ciudad: 'CABA',
      lat: -34.5,
      lng: -58.4,
      fotos: ['https://example.com/1.jpg'],
      fingerprint: 'cabildo 2150|caba|2',
    });
  });

  it.each([
    [{ precio: 'Consultar' }, 'precio'],
    [{ precio: 0 }, 'precio'],
    [{ precio: '480.000' }, 'moneda'],
    [{ urlOriginal: 'javascript:alert(1)' }, 'urlOriginal'],
    [{ direccion: ' ' }, 'direccion'],
  ])('descarta el aviso si es inválido: %o', (change, field) => {
    const normalize = () => normalizeListing({ ...raw, ...change });
    expect(normalize).toThrow(InvalidListingError);
    expect(normalize).toThrow(field);
  });
});

describe('lectura de campos', () => {
  it.each([
    ['$ 480.000', 480_000],
    ['1.250.000', 1_250_000],
    ['$700.000,00', 700_000],
    ['1,250.50', 1251],
    [' 850', 850],
    [48.4, 48],
    ['1,5 millones', null],
    ['500 mil', null],
    ['Consultar', null],
    ['', null],
    [Number.NaN, null],
  ])('número %j → %j', (value, expected) => {
    expect(parseNumber(value)).toBe(expected);
  });

  it.each([
    ['U$S 850', 'USD'],
    ['US$', 'USD'],
    ['usd', 'USD'],
    ['Dólares', 'USD'],
    ['$', 'ARS'],
    ['Pesos', 'ARS'],
    ['850', null],
    [850, null],
  ])('moneda %j → %j', (value, expected) => {
    expect(parseMoneda(value)).toBe(expected);
  });

  it.each([
    ['Sin expensas', 0],
    ['+ $ 140.000 expensas', 140_000],
    ['U$S 100', null],
    ['Consultar', null],
    [null, null],
  ])('expensas %j → %j', (value, expected) => {
    expect(parseExpensas(value)).toBe(expected);
  });

  it.each([
    ['Monoambiente', 1],
    ['2 amb', 2],
    ['3 Ambientes', 3],
    ['4', 4],
    [2, 2],
    ['2 dormitorios', null],
    ['2 1/2 amb', null],
    [1.5, null],
    [99, null],
    ['-', null],
  ])('ambientes %j → %j', (value, expected) => {
    expect(parseAmbientes(value)).toBe(expected);
  });

  it.each([
    ['45 m²', 45],
    ['48,4 m2 cubiertos', 48],
    ['1.200 mts', 1200],
    ['70', 70],
    [0, null],
    ['', null],
  ])('m2 %j → %j', (value, expected) => {
    expect(parseM2(value)).toBe(expected);
  });
});
