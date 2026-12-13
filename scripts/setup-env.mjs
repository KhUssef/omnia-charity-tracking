// Crée .env.docker (conteneur MySQL) et .env (backend lancé sur la machine) avec des secrets aléatoires.
// Ne remplace jamais un fichier existant, réutilise les valeurs déjà présentes pour que les deux
// fichiers restent cohérents, et n'affiche aucun secret.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const secret = (bytes) => randomBytes(bytes).toString('hex');

function readEnv(file) {
  const path = join(root, file);
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)=(.+)$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}

// Valeurs déjà définies dans l'un des deux fichiers, sinon générées
const existing = { ...readEnv('.env'), ...readEnv('.env.docker') };
const pick = (key, generate) => existing[key] || generate();

// Le mot de passe applicatif doit être identique côté MySQL et côté backend
const dbPassword = existing.MYSQL_PASSWORD || existing.DATABASE_PASSWORD || secret(16);
const values = {
  DATABASE_USERNAME: pick('DATABASE_USERNAME', () => 'omnia'),
  DATABASE_PASSWORD: dbPassword,
  DATABASE_NAME: pick('DATABASE_NAME', () => 'omnia'),
  MYSQL_ROOT_PASSWORD: pick('MYSQL_ROOT_PASSWORD', () => secret(16)),
  MYSQL_DATABASE: pick('MYSQL_DATABASE', () => 'omnia'),
  MYSQL_USER: pick('MYSQL_USER', () => 'omnia'),
  MYSQL_PASSWORD: dbPassword,
  JWT_SECRET: pick('JWT_SECRET', () => secret(48)),
  JWT_REFRESH_SECRET: pick('JWT_REFRESH_SECRET', () => secret(48)),
};

function build(example, overrides = {}) {
  const merged = { ...values, ...overrides };
  return readFileSync(join(root, example), 'utf8')
    .split(/\r?\n/)
    .map((line) => {
      const key = line.match(/^([A-Z_]+)=/)?.[1];
      return key && key in merged ? `${key}=${merged[key]}` : line;
    })
    .join('\n');
}

function create(target, example, overrides) {
  if (existsSync(join(root, target))) {
    console.log(`${target} existe déjà : conservé tel quel.`);
    return;
  }
  writeFileSync(join(root, target), build(example, overrides));
  console.log(`${target} créé avec des secrets aléatoires.`);
}

// .env.docker : lu par docker compose ; le port 3307 de la machine pointe vers 3306 dans le conteneur
create('.env.docker', '.env.docker.example');
// .env : lu par le backend lancé sur la machine, qui joint MySQL via le port publié
create('.env', '.env.example', { DATABASE_HOST: 'localhost', DATABASE_PORT: '3307' });
