import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { seedMock } from '../prisma/seed-mock.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  type PropertiesPage,
  propertiesPageSchema,
  propertySchema,
} from '../src/properties/properties.schema.js';

describe('/properties', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;

  const buscar = async (query = ''): Promise<PropertiesPage> => {
    const res = await app.inject(`/properties${query}`);
    expect(res.statusCode, res.body).toBe(200);
    return propertiesPageSchema.parse(res.json());
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    prisma = app.get(PrismaService, { strict: false });

    const [{ db }] = await prisma.$queryRaw<
      { db: string }[]
    >`SELECT current_database() AS db`;
    if (!db.endsWith('_test')) throw new Error(`Base inesperada: ${db}`);

    await prisma.property.deleteMany();
    await seedMock(prisma);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('correr el seed de nuevo no duplica avisos', async () => {
    await seedMock(prisma);
    expect(await prisma.property.count()).toBe(30);
    expect(await prisma.listing.count()).toBe(30);
  });

  it('pagina sin repetir ni perder propiedades', async () => {
    const paginas = await Promise.all(
      [1, 2, 3, 4].map((n) => buscar(`?porPagina=8&pagina=${n}`)),
    );
    expect(paginas.map((p) => p.items.length)).toEqual([8, 8, 8, 6]);
    expect(paginas[0]).toMatchObject({ total: 30, totalPaginas: 4 });
    const ids = paginas.flatMap((p) => p.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(30);
  });

  it('devuelve una página vacía después de la última', async () => {
    expect(await buscar('?pagina=99')).toMatchObject({ items: [], total: 30 });
  });

  it('filtra por barrio sin distinguir mayúsculas ni tildes', async () => {
    const { items, total } = await buscar('?barrio=palermo');
    expect(total).toBe(5);
    expect(items.every((i) => i.barrio === 'Palermo')).toBe(true);
    const nunez = await buscar(`?barrio=${encodeURIComponent('NÚÑEZ')}`);
    expect(nunez.total).toBe(2);
    expect((await buscar('?barrio=nunez')).total).toBe(2);
  });

  it.each(['%', 'Palerm_', '\\'])('trata "%s" como texto', async (barrio) => {
    const { total } = await buscar(`?barrio=${encodeURIComponent(barrio)}`);
    expect(total).toBe(0);
  });

  it('combina los filtros', async () => {
    const { items } = await buscar(
      '?barrio=Palermo&ambientes=2&moneda=ARS&precioMax=780000',
    );
    expect(items.map((i) => i.direccion)).toEqual(['Honduras 5230']);
    const masBarato = await buscar(
      '?barrio=Palermo&ambientes=2&moneda=ARS&precioMax=779999',
    );
    expect(masBarato.total).toBe(0);
  });

  it('ordena por precio dentro de una moneda', async () => {
    const asc = await buscar('?moneda=USD&orden=precio');
    const precios = asc.items.map((i) => i.precio);
    expect(precios).toEqual([500, 850, 950, 1100, 1200, 1600, 2500]);
    const desc = await buscar('?moneda=USD&orden=-precio');
    expect(desc.items.map((i) => i.precio)).toEqual(precios.toReversed());
  });

  it('responde 400 si se ordena por precio sin moneda', async () => {
    const res = await app.inject('/properties?orden=precio');
    expect(res.statusCode).toBe(400);
  });

  it('devuelve una propiedad por id con su aviso', async () => {
    const { items } = await buscar('?porPagina=1');
    const res = await app.inject(`/properties/${items[0].id}`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('fingerprint');
    const property = propertySchema.parse(res.json());
    expect(property).toEqual(items[0]);
    expect(property.listings).toHaveLength(1);
    expect(property.listings[0].fuente).toBe('mock');
  });

  it('responde 404 si la propiedad no existe', async () => {
    const res = await app.inject('/properties/no-existe');
    expect(res.statusCode).toBe(404);
  });

  it('lista los barrios con deptos activos, sin repetir escrituras', async () => {
    const barrios = async () => {
      const res = await app.inject('/barrios');
      expect(res.statusCode, res.body).toBe(200);
      return res.json();
    };
    const iniciales = await barrios();
    expect(iniciales).toEqual([
      { nombre: 'Almagro', cantidad: 1 },
      { nombre: 'Belgrano', cantidad: 4 },
      { nombre: 'Caballito', cantidad: 4 },
      { nombre: 'Centro', cantidad: 2 },
      { nombre: 'Núñez', cantidad: 2 },
      { nombre: 'Palermo', cantidad: 5 },
      { nombre: 'Recoleta', cantidad: 4 },
      { nombre: 'San Telmo', cantidad: 3 },
      { nombre: 'Villa Crespo', cantidad: 3 },
      { nombre: 'Villa Urquiza', cantidad: 2 },
    ]);

    const palermo = (await buscar('?barrio=Palermo')).items[0];
    await prisma.property.update({
      where: { id: palermo.id },
      data: { barrio: 'PALERMO' },
    });
    await prisma.property.updateMany({
      where: { barrio: 'Almagro' },
      data: { activo: false },
    });
    expect(await barrios()).toEqual(iniciales.slice(1));

    await prisma.property.updateMany({
      where: { barrio: 'Almagro' },
      data: { activo: true },
    });
  });

  it('oculta propiedades y avisos inactivos', async () => {
    const [inactiva, sinAviso] = (await buscar('?porPagina=2')).items;
    await prisma.property.update({
      where: { id: inactiva.id },
      data: { activo: false },
    });
    await prisma.listing.updateMany({
      where: { propertyId: sinAviso.id },
      data: { activo: false },
    });

    expect((await buscar()).total).toBe(29);
    const oculta = await app.inject(`/properties/${inactiva.id}`);
    expect(oculta.statusCode).toBe(404);
    const visible = await app.inject(`/properties/${sinAviso.id}`);
    expect(visible.json().listings).toEqual([]);
  });
});
