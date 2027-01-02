import { parseAddress } from './address.js';
import { createFingerprint, findDuplicate } from './deduplicator.js';

describe('parseAddress', () => {
  it.each([
    ['Gorriti 4510', 'gorriti', 4510, null],
    ['Avenida Pueyrredón N° 1640', 'pueyrredon', 1640, null],
    ['Av. 9 de Julio 1200', '9 de julio', 1200, null],
    ['25 de Mayo 300', '25 de mayo', 300, null],
    ['Calle 50 780', '50', 780, null],
    ['Diagonal 74 1530', 'diagonal 74', 1530, null],
    ['Gorriti 4510, Piso 3 Dto B', 'gorriti', 4510, '3b'],
    ['Gorriti 4510 3° B', 'gorriti', 4510, '3b'],
    ['Gorriti 4510 PB A', 'gorriti', 4510, 'pba'],
    ['Gorriti 4510, Palermo', 'gorriti', 4510, null],
  ])('lee "%s"', (text, street, number, unit) => {
    expect(parseAddress(text)).toEqual({ street, number, unit });
  });

  it.each([
    'Gorriti al 4500',
    'Gorriti 4500 - 4600',
    'Gorriti y Thames',
    'Gorriti s/n',
    'Calle 50 entre 7 y 8',
    'Av. 25 de Mayo',
    'Palermo',
  ])('no acepta "%s" como altura exacta', (text) => {
    expect(parseAddress(text)).toBeNull();
  });
});

describe('createFingerprint', () => {
  it('coincide aunque la dirección esté escrita distinto', () => {
    const a = createFingerprint('Av. Pueyrredón 1640', 'CABA', 1);
    const b = createFingerprint('AVENIDA PUEYRREDON 1640, 2 A', 'caba', 1);
    expect(a).toBe(b);
  });

  it('no existe sin ambientes', () => {
    expect(createFingerprint('Gorriti 4510', 'CABA', null)).toBeNull();
  });
});

describe('findDuplicate', () => {
  const base = {
    direccion: 'Gorriti 4510',
    precio: 100_000,
    moneda: 'ARS',
    m2: 50,
  };

  it('acepta diferencias de menos de 10%', () => {
    const similar = { ...base, precio: 109_000, m2: 47 };
    expect(findDuplicate(base, [similar])).toBe(similar);
  });

  it.each([{ precio: 90_000 }, { m2: 45 }, { m2: null }, { moneda: 'USD' }])(
    'no une si cambia %o',
    (change) => {
      expect(findDuplicate(base, [{ ...base, ...change }])).toBeNull();
    },
  );

  it('no une dos unidades distintas del mismo edificio', () => {
    const a = { ...base, direccion: 'Gorriti 4510 3° B' };
    const b = { ...base, direccion: 'Gorriti 4510 5° A' };
    expect(findDuplicate(a, [b])).toBeNull();
    expect(findDuplicate(a, [base])).toBe(base);
  });

  it('elige el precio más cercano', () => {
    const far = { ...base, precio: 108_000 };
    const near = { ...base, precio: 101_000 };
    expect(findDuplicate(base, [far, near])).toBe(near);
  });
});
