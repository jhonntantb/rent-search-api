import { Logger } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { INGESTION_JOB } from '../src/ingestion/ingestion.job.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('IngestionJob', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    await moduleRef.init();
  });

  afterAll(async () => {
    await moduleRef?.close();
  });

  it('queda programado cada 6 horas y carga los avisos del mock', async () => {
    const prisma = moduleRef.get(PrismaService, { strict: false });
    const [{ db }] = await prisma.$queryRaw<
      { db: string }[]
    >`SELECT current_database() AS db`;
    if (!db.endsWith('_test')) throw new Error(`Base inesperada: ${db}`);
    await prisma.property.deleteMany();

    const job = moduleRef
      .get(SchedulerRegistry, { strict: false })
      .getCronJob(INGESTION_JOB);
    const [first, second] = job.nextDates(2);
    expect(second.diff(first, 'hours').hours).toBe(6);

    await job.fireOnTick();
    expect(await prisma.listing.count({ where: { fuente: 'mock' } })).toBe(30);
  });
});
