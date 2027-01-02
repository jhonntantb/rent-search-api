import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IngestionService } from '../src/ingestion/ingestion.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { PropertyCruda, Source } from '../src/sources/source.interface.js';

const raw = (change: Partial<PropertyCruda> = {}): PropertyCruda => ({
  idEnFuente: '1',
  urlOriginal: 'https://a.example.com/1',
  titulo: 'Depto en Palermo',
  precio: '$ 500.000',
  moneda: null,
  expensas: null,
  ambientes: '2 amb',
  m2: '45 m²',
  direccion: 'Av. Gorriti 4510',
  barrio: 'Palermo',
  ciudad: 'CABA',
  lat: null,
  lng: null,
  fotos: [],
  ...change,
});

const source = (name: string, ...listings: PropertyCruda[]): Source => ({
  name,
  search: async () => listings,
});

const urlB = 'https://b.example.com/9';
const sameInB = (change: Partial<PropertyCruda> = {}) =>
  raw({
    idEnFuente: '9',
    urlOriginal: urlB,
    precio: 480_000,
    moneda: 'ARS',
    ambientes: 2,
    m2: 46,
    direccion: 'GORRITI 4510, 3 B',
    ciudad: 'Capital Federal',
    lat: -34.59,
    lng: -58.42,
    ...change,
  });

describe('IngestionService', () => {
  let prisma: PrismaService;

  const ingest = (...sources: Source[]) =>
    new IngestionService(prisma, sources).run();
  const properties = () =>
    prisma.property.findMany({
      include: { listings: { orderBy: { fuente: 'asc' } } },
      orderBy: { creadoEn: 'asc' },
    });

  beforeAll(async () => {
    Logger.overrideLogger(false);
    prisma = new PrismaService(new ConfigService());
    const [{ db }] = await prisma.$queryRaw<
      { db: string }[]
    >`SELECT current_database() AS db`;
    if (!db.endsWith('_test')) throw new Error(`Base inesperada: ${db}`);
  });

  beforeEach(async () => {
    await prisma.property.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('une el mismo depto de dos fuentes, con sus dos URLs', async () => {
    const summaries = await ingest(source('a', raw()), source('b', sameInB()));
    expect(summaries).toMatchObject([{ created: 1 }, { merged: 1 }]);

    const [property, ...others] = await properties();
    expect(others).toEqual([]);
    expect(property.listings.map((l) => l.urlOriginal)).toEqual([
      'https://a.example.com/1',
      urlB,
    ]);
    expect(property).toMatchObject({ precio: 480_000, lat: -34.59 });
  });

  it('correr dos veces no crea ni modifica propiedades', async () => {
    const sources = [source('a', raw()), source('b', sameInB())];
    await ingest(...sources);
    const [before] = await properties();
    const summaries = await ingest(...sources);
    const after = await properties();

    expect(summaries).toMatchObject([{ updated: 1 }, { updated: 1 }]);
    expect(after).toHaveLength(1);
    expect(after[0].listings).toHaveLength(2);
    expect(after[0].actualizadoEn).toEqual(before.actualizadoEn);
    expect(after[0].listings[0].vistoEn.getTime()).toBeGreaterThan(
      before.listings[0].vistoEn.getTime(),
    );
  });

  it('actualiza el precio con el aviso más barato', async () => {
    await ingest(source('a', raw()), source('b', sameInB()));
    await ingest(source('b', sameInB({ precio: 530_000 })));
    expect((await properties())[0].precio).toBe(500_000);
  });

  it('no mezcla monedas si un aviso pasa a USD', async () => {
    await ingest(source('a', raw()), source('b', sameInB()));
    await ingest(source('b', sameInB({ precio: 400, moneda: 'USD' })));
    expect((await properties())[0]).toMatchObject({
      precio: 500_000,
      moneda: 'ARS',
    });
  });

  it('no une dos avisos vigentes de la misma fuente', async () => {
    await ingest(source('a', raw(), raw({ idEnFuente: '2' })));
    expect(await properties()).toHaveLength(2);
  });

  it('reactiva un aviso que vuelve a aparecer', async () => {
    await ingest(source('a', raw()));
    await prisma.listing.updateMany({ data: { activo: false } });
    await prisma.property.updateMany({ data: { activo: false } });
    await ingest(source('a', raw()));
    expect((await properties())[0]).toMatchObject({
      activo: true,
      listings: [{ activo: true }],
    });
  });

  it('un aviso inválido o una fuente caída no frenan el resto', async () => {
    const broken: Source = {
      name: 'rota',
      search: () => Promise.reject(new Error('timeout')),
    };
    const invalid = raw({ idEnFuente: '2', precio: 'Consultar' });
    expect(await ingest(broken, source('a', invalid, raw()))).toMatchObject([
      { failure: 'timeout', created: 0 },
      { failure: null, received: 2, discarded: 1, created: 1, errors: 0 },
    ]);
  });

  describe('avisos que dejan de aparecer', () => {
    const other = raw({ idEnFuente: '2', direccion: 'Thames 1820' });
    const withoutFirst = source('a', other);
    const first = () =>
      prisma.listing.findUniqueOrThrow({
        where: { fuente_idEnFuente: { fuente: 'a', idEnFuente: '1' } },
        include: { property: true },
      });

    it('da de baja el aviso y el depto en la tercera corrida', async () => {
      await ingest(source('a', raw(), other));
      await ingest(withoutFirst);
      await ingest(withoutFirst);
      expect(await first()).toMatchObject({ activo: true, ausencias: 2 });

      expect(await ingest(withoutFirst)).toMatchObject([{ deactivated: 1 }]);
      expect(await first()).toMatchObject({
        activo: false,
        property: { activo: false },
      });
      expect(await prisma.property.count({ where: { activo: true } })).toBe(1);
    });

    it('si reaparece, la cuenta vuelve a empezar', async () => {
      await ingest(source('a', raw(), other));
      await ingest(withoutFirst);
      await ingest(withoutFirst);
      await ingest(source('a', raw(), other));
      await ingest(withoutFirst);
      expect(await first()).toMatchObject({ activo: true, ausencias: 1 });
    });

    it('un aviso visto pero inválido no cuenta como ausente', async () => {
      await ingest(source('a', raw(), other));
      await ingest(withoutFirst);
      await ingest(source('a', raw({ precio: 'Consultar' }), other));
      expect(await first()).toMatchObject({ activo: true, ausencias: 0 });
    });

    it('no cuenta corridas fallidas, vacías ni de otra fuente', async () => {
      await ingest(source('a', raw()));
      const broken: Source = {
        name: 'a',
        search: () => Promise.reject(new Error('timeout')),
      };
      for (let i = 0; i < 3; i++) {
        await ingest(broken, source('a'), source('b', other));
      }
      expect(await first()).toMatchObject({ activo: true, ausencias: 0 });
    });

    it('si queda otra publicación, el depto sigue con su precio', async () => {
      await ingest(source('a', raw()), source('b', sameInB()));
      const withoutSame = source('b', other);
      for (let i = 0; i < 3; i++) await ingest(withoutSame);

      const property = (await first()).property;
      expect(property).toMatchObject({ activo: true, precio: 500_000 });
    });
  });
});
