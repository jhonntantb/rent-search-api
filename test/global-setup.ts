import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database.js';

// Crea la base de test si no existe y aplica las migraciones.
export default function setup() {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
