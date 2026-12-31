import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { chooseSources } from './active-sources.js';
import { type Source, SOURCES } from './source.interface.js';
import { SourcesModule } from './sources.module.js';

const source = (name: string): Source => ({
  name,
  search: async () => [],
});
const available = [source('mock'), source('zonaprop'), source('argenprop')];

describe('elegirsources', () => {
  const names = (active: string, isProduction = false) =>
    chooseSources(available, active, isProduction).map((f) => f.name);

  it('devuelve solo las sources nombradas', () => {
    expect(names('mock')).toEqual(['mock']);
    expect(names('zonaprop,argenprop', true)).toEqual([
      'zonaprop',
      'argenprop',
    ]);
  });

  it('ignora espacios, mayúsculas, comas de más y repetidos', () => {
    expect(names(' Zonaprop , zonaprop,, ')).toEqual(['zonaprop']);
  });

  it('acepta que no haya ninguna fuente activa', () => {
    expect(names('')).toEqual([]);
  });

  it('rechaza una fuente que no existe', () => {
    expect(() => names('zonaprp')).toThrow(/"zonaprp".*mock, zonaprop/);
  });

  it('rechaza mock en producción, aunque haya sources reales', () => {
    expect(() => names('zonaprop,mock', true)).toThrow(/producción/);
  });
});

describe('SourcesModule', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const saveSources = async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        SourcesModule,
      ],
    }).compile();
    return moduleRef.get<Source[]>(SOURCES, { strict: false });
  };

  it('inyecta el adaptador mock con sus 30 avisos', async () => {
    vi.stubEnv('ACTIVE_SOURCES', 'mock');
    const sources = await saveSources();
    expect(sources.map((f) => f.name )).toEqual(['mock']);

    const listing = await sources[0].search();
    expect(new Set(listing.map((a) => a.idEnFuente)).size).toBe(30);
  });

  it('no arranca con mock en producción', async () => {
    vi.stubEnv('ACTIVE_SOURCES', 'mock');
    vi.stubEnv('NODE_ENV', 'production');
    await expect(saveSources()).rejects.toThrow(/producción/);
  });

  it('no arranca si falta ACTIVE_SOURCES', async () => {
    vi.stubEnv('ACTIVE_SOURCES', undefined);
    await expect(saveSources()).rejects.toThrow(/ACTIVE_SOURCES/);
  });
});
