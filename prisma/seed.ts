import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedMock } from './seed-mock.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('El seed carga avisos falsos: no se corre en producción');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  const { created, updated, discarded, errors, failure } =
    await seedMock(prisma);
  console.log(`Listing mock: ${created} nuevos, ${updated} actualizados`);
  if (failure || discarded || errors) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
