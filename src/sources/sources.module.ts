import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chooseSources } from './active-sources.js';
import { MockAdapter } from './mock.adapter.js';
import { type Source, SOURCES } from './source.interface.js';

// Para sumar una source: crear su adaptador y agregarlo a esta lista.
const ADAPTERS = [MockAdapter];

@Module({
  providers: [
    ...ADAPTERS,
    {
      provide: SOURCES,
      inject: [ConfigService, ...ADAPTERS],
      useFactory: (config: ConfigService, ...disponibles: Source[]) =>
        chooseSources(
          disponibles,
          config.getOrThrow<string>('ACTIVE_SOURCES'),
          config.get<string>('NODE_ENV') === 'production',
        ),
    },
  ],
  exports: [SOURCES],
})
export class SourcesModule {}
