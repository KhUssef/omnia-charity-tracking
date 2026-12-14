// Exécuté avant chaque fichier de test, AVANT l'import d'AppModule (qui lit process.env au chargement).
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config({ path: join(__dirname, '..', '.env') });

// Base dédiée : on ne touche jamais à la base de développement
process.env.DATABASE_NAME = 'omnia_test';
process.env.DATABASE_HOST =
  process.env.E2E_DATABASE_HOST || process.env.DATABASE_HOST || 'localhost';
process.env.DATABASE_PORT =
  process.env.E2E_DATABASE_PORT || process.env.DATABASE_PORT || '3307';
// Secrets JWT propres aux tests (jamais ceux de l'environnement réel)
process.env.JWT_SECRET = 'e2e-test-access-secret';
process.env.JWT_REFRESH_SECRET = 'e2e-test-refresh-secret';
process.env.OPENAI_API_KEY = '';
