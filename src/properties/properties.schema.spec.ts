import { Controller, Get, Module, Query } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ZodSerializerDto } from 'nestjs-zod';
import { AppModule } from '../app.module.js';
import { PropertiesPageDto } from './dto/property.dto.js';
import { SearchPropertiesDto } from './dto/search-properties.dto.js';
import {
  propertiesPageSchema,
  searchPropertiesSchema,
} from './properties.schema.js';

const property = {
  id: 'p1',
  titulo: 'Depto en Palermo',
  precio: 500_000,
  moneda: 'ARS' as const,
  expensas: null,
  ambientes: 2,
  m2: null,
  direccion: 'Gorriti 4500',
  barrio: 'Palermo',
  ciudad: 'CABA',
  lat: null,
  lng: null,
  fotos: [],
  listings: [
    {
      fuente: 'mock',
      urlOriginal: 'https://example.com/1',
      precio: 500_000,
      moneda: 'ARS' as const,
      expensas: null,
    },
  ],
  actualizadoEn: new Date('2026-12-30T12:00:00.000Z'),
};

describe('searchPropertiesSchema', () => {
  it('completa los valores por defecto', () => {
    expect(searchPropertiesSchema.parse({})).toEqual({
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
    });
  });

  it('convierte los números que llegan como texto', () => {
    expect(
      searchPropertiesSchema.parse({
        barrio: ' Palermo ',
        precioMax: '600000',
        ambientes: '2',
        moneda: 'ARS',
        orden: '-precio',
        pagina: '3',
        porPagina: '10',
      }),
    ).toEqual({
      barrio: 'Palermo',
      precioMax: 600_000,
      ambientes: 2,
      moneda: 'ARS',
      orden: '-precio',
      pagina: 3,
      porPagina: 10,
    });
  });

  it.each([{ precioMax: '1000' }, { orden: 'precio' }, { orden: '-precio' }])(
    'exige moneda si se usa el precio: %o',
    (query) => {
      const result = searchPropertiesSchema.safeParse(query);
      expect(result.error?.issues.map((i) => i.path)).toEqual([['moneda']]);
    },
  );

  it.each([
    { precioMax: 'abc', moneda: 'ARS' },
    { precioMax: '', moneda: 'ARS' },
    { precioMax: '2147483648', moneda: 'ARS' },
    { ambientes: '1.5' },
    { moneda: 'EUR' },
    { orden: 'm2' },
    { barrio: ' ' },
    { pagina: '0' },
    { porPagina: '101' },
  ])('rechaza %o', (query) => {
    expect(searchPropertiesSchema.safeParse(query).success).toBe(false);
  });
});

describe('validación global', () => {
  // Controller de prueba: el real llega en la etapa 3.
  @Controller('contrato')
  class ContratoController {
    @Get()
    @ZodSerializerDto(PropertiesPageDto)
    buscar(@Query() query: SearchPropertiesDto) {
      return {
        items: [{ ...property, fingerprint: 'interno' }],
        total: 1,
        pagina: query.pagina,
        porPagina: query.porPagina,
        totalPaginas: 1,
      };
    }
  }

  // Toma los providers reales de AppModule, sin los módulos que usan la base.
  @Module({
    controllers: [ContratoController],
    providers: Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AppModule),
  })
  class ContratoModule {}

  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ContratoModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('entrega la query ya convertida y oculta los campos internos', async () => {
    const res = await app.inject('/contrato?pagina=2&porPagina=5');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ pagina: 2, porPagina: 5 });
    expect(body.items[0]).not.toHaveProperty('fingerprint');
    expect(body.items[0].actualizadoEn).toBe('2026-12-30T12:00:00.000Z');
    // El front puede leer la respuesta con el mismo esquema.
    expect(propertiesPageSchema.parse(body).items).toEqual([property]);
  });

  it('responde 400 con el detalle del campo', async () => {
    const res = await app.inject('/contrato?orden=precio');
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toMatchObject([{ path: ['moneda'] }]);
  });
});
