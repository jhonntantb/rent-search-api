import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  IngestionService,
  type SourceSummary,
} from '../src/ingestion/ingestion.service.js';
import { MockAdapter } from '../src/sources/mock.adapter.js';

export async function seedMock(prisma: PrismaClient): Promise<SourceSummary> {
  const [summary] = await new IngestionService(prisma, [
    new MockAdapter(),
  ]).run();
  return summary;
}
