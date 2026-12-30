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
  console.log(`${await seedMock(prisma)} avisos mock cargados`);
} finally {
  await prisma.$disconnect();
}
