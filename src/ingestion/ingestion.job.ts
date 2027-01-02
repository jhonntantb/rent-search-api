import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IngestionService } from './ingestion.service.js';

export const INGESTION_JOB = 'ingestion';

@Injectable()
export class IngestionJob {
  constructor(private readonly ingestion: IngestionService) {}

  // Si una corrida tarda más de 6 horas, la siguiente se saltea.
  @Cron(CronExpression.EVERY_6_HOURS, {
    name: INGESTION_JOB,
    waitForCompletion: true,
  })
  async run(): Promise<void> {
    await this.ingestion.run();
  }
}
