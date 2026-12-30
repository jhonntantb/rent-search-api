import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PropertiesModule } from './properties/properties.module.js';
import { SourcesModule } from './sources/sources.module.js';
import { IngestionModule } from './ingestion/ingestion.module.js';

@Module({
  imports: [PrismaModule, PropertiesModule, SourcesModule, IngestionModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
