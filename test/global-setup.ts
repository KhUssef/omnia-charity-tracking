// Crée la base omnia_test et donne les droits à l'utilisateur applicatif.
// Nécessite le conteneur MySQL (`docker compose up -d mysql`) et MYSQL_ROOT_PASSWORD
// (dans .env.docker) ou E2E_DB_ROOT_PASSWORD.
import * as dotenv from 'dotenv';
import { join } from 'path';
import { createConnection } from 'mysql2/promise';

export default async function globalSetup() {
  dotenv.config({ path: join(__dirname, '..', '.env') });
  dotenv.config({ path: join(__dirname, '..', '.env.docker') });

  const host = process.env.E2E_DATABASE_HOST || 'localhost';
  const port = parseInt(process.env.E2E_DATABASE_PORT || '3307', 10);
  const rootPassword =
    process.env.E2E_DB_ROOT_PASSWORD || process.env.MYSQL_ROOT_PASSWORD;
  const appUser = process.env.DATABASE_USERNAME;

  if (!rootPassword) {
    throw new Error(
      'e2e : MYSQL_ROOT_PASSWORD (ou E2E_DB_ROOT_PASSWORD) est requis pour créer la base omnia_test.',
    );
  }

  const conn = await createConnection({
    host,
    port,
    user: 'root',
    password: rootPassword,
  });
  try {
    await conn.query('CREATE DATABASE IF NOT EXISTS `omnia_test`');
    if (appUser && appUser !== 'root') {
      await conn.query("GRANT ALL PRIVILEGES ON `omnia_test`.* TO ?@'%'", [
        appUser,
      ]);
      await conn.query('FLUSH PRIVILEGES');
    }
  } finally {
    await conn.end();
  }
}
