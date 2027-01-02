import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SourcesModule } from '../sources/sources.module.js';
import { IngestionService } from './ingestion.service.js';

@Module({
  imports: [PrismaModule, SourcesModule],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
