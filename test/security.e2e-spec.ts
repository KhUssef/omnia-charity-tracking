import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService as NestConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { Repository } from 'typeorm';
import { User, UserRole } from '../src/user/entities/user.entity';
import { ConfigService } from '../src/config/config.service';
import { createTestApp } from './utils/create-app';

const ID = '3f1f5a0e-2b7c-4c1e-9d55-0a1b2c3d4e5f';
const PASSWORD = 'E2e-Password-1';
const SUFFIX = `${Date.now()}`;

type Role = 'ADMIN' | 'EMPLOYEE' | 'USER';
const ALL: Role[] = ['ADMIN', 'EMPLOYEE', 'USER'];
const AE: Role[] = ['ADMIN', 'EMPLOYEE'];
const A: Role[] = ['ADMIN'];

// [méthode, chemin, rôles autorisés]
const PROTECTED: [string, string, Role[]][] = [
  ['get', '/api/aid', AE],
  ['post', '/api/aid', AE],
  ['delete', `/api/aid/${ID}`, AE],
  ['get', '/api/aid-distribution', AE],
  ['delete', `/api/aid-distribution/${ID}`, A],
  ['get', '/api/visit', AE],
  ['post', '/api/visit', A],
  ['patch', `/api/visit/${ID}`, A],
  ['delete', `/api/visit/${ID}`, A],
  ['get', '/api/deposits', AE],
  ['post', '/api/deposits', A],
  ['delete', `/api/deposits/${ID}`, A],
  ['post', '/api/location', A],
  ['delete', `/api/location/${ID}`, A],
  ['get', '/api/family', AE],
  ['delete', `/api/family/${ID}`, A],
  ['get', '/api/user', A],
  ['post', '/api/user', A],
  ['post', `/api/user/${ID}/assign-visit/${ID}`, A],
  ['get', '/api/contact', A],
  ['post', '/api/news', A],
  ['get', '/api/task', AE],
  ['get', '/api/admin/summary', AE],
  ['get', '/api/vulnerability', AE],
  ['get', '/api/visit-plan', AE],
  ['get', `/api/ai-recommendation/${ID}`, AE],
  ['get', '/api/dashboard/users/activity', A],
  ['get', '/api/dashboard/ai/risk-map', AE],
  ['get', '/api/traceability', ALL],
  ['get', '/api/user/me', ALL],
  ['get', '/api/auth/me', ALL],
];

describe("Sécurité de l'API (e2e)", () => {
  let app: INestApplication;
  let users: Repository<User>;
  const tokens = {} as Record<Role, string>;
  const emails: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    users = app.get(getRepositoryToken(User));
    const hash = await bcrypt.hash(PASSWORD, 10);

    for (const role of ALL) {
      const email = `e2e-${role.toLowerCase()}-${SUFFIX}@test.local`;
      emails.push(email);
      await users.save(
        users.create({
          name: `e2e ${role}`,
          email,
          password: hash,
          salt: 'x',
          role: role as UserRole,
        }),
      );
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: PASSWORD });
      expect(res.status).toBe(201);
      tokens[role] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    for (const email of emails) await users.delete({ email });
    await app.close();
  });

  const call = (method: string, path: string, token?: string) => {
    const req = (request(app.getHttpServer()) as any)[method](
      path,
    ) as request.Test;
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send({});
  };

  describe.each(PROTECTED)('%s %s', (method, path, allowed) => {
    it('renvoie 401 sans token', async () => {
      expect((await call(method, path)).status).toBe(401);
    });

    it('renvoie 401 avec un token invalide', async () => {
      expect((await call(method, path, 'not-a-jwt')).status).toBe(401);
    });

    const forbidden = ALL.filter((r) => !allowed.includes(r));
    if (forbidden.length > 0) {
      it.each(forbidden)('renvoie 403 pour le rôle %s', async (role) => {
        expect((await call(method, path, tokens[role])).status).toBe(403);
      });
    }

    it.each(allowed)(
      'laisse passer le rôle %s (ni 401 ni 403)',
      async (role) => {
        const { status } = await call(method, path, tokens[role]);
        expect([401, 403]).not.toContain(status);
      },
    );
  });

  describe('routes publiques', () => {
    it.each([
      ['get', '/api'],
      ['get', '/api/dashboard/stats'],
      ['get', '/api/news'],
      ['get', '/api/location/boundaries'],
    ])('%s %s répond sans token', async (method, path) => {
      expect((await call(method, path)).status).toBe(200);
    });

    it('POST /api/chatbot répond sans token et explique le score avec la formule réelle', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/chatbot')
        .send({ message: "Comment est calculé le score d'une famille ?" });

      expect(res.status).toBe(201);
      expect(res.body.reply).toContain('nombre de personnes du foyer');
      expect(res.body.reply).not.toContain('+25');
    });

    it('POST /api/chatbot ne prend pas « pardon » pour une demande de don', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/chatbot')
        .send({ message: 'pardon' });

      expect(res.status).toBe(201);
      expect(res.body.reply).not.toContain('faire un don');
    });

    it('POST /api/contact accepte un message anonyme valide', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/contact')
        .send({ name: 'Test', email: 'test@test.local', message: 'Bonjour' });
      expect(res.status).toBe(201);
    });
  });

  describe('validation', () => {
    it('rejette un champ inconnu (forbidNonWhitelisted)', async () => {
      const res = await request(app.getHttpServer()).post('/api/contact').send({
        name: 'Test',
        email: 'test@test.local',
        message: 'Bonjour',
        extra: 'x',
      });
      expect(res.status).toBe(400);
    });

    it('rejette un corps invalide', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/contact')
        .send({ name: '', email: 'pas-un-email', message: '' });
      expect(res.status).toBe(400);
    });

    it("interdit de choisir son rôle à l'inscription", async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          name: 'Evil',
          email: `evil-${SUFFIX}@test.local`,
          password: PASSWORD,
          role: 'ADMIN',
        });
      expect(res.status).toBe(400);
    });

    it("crée un compte USER à l'inscription", async () => {
      const email = `reg-${SUFFIX}@test.local`;
      emails.push(email);
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ name: 'Reg', email, password: PASSWORD });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('USER');
    });

    it('rejette un identifiant non UUID', async () => {
      const res = await call('delete', '/api/aid/pas-un-uuid', tokens.ADMIN);
      expect(res.status).toBe(400);
    });
  });

  describe('secrets JWT', () => {
    const build = (env: Record<string, string | undefined>) =>
      new ConfigService({
        get: (key: string) => env[key],
      } as unknown as NestConfigService);

    it('refuse de démarrer sans JWT_SECRET', () => {
      expect(() =>
        build({ JWT_REFRESH_SECRET: 'r', DATABASE_PASSWORD: 'p' }),
      ).toThrow(/JWT_SECRET/);
    });

    it('refuse de démarrer sans JWT_REFRESH_SECRET', () => {
      expect(() => build({ JWT_SECRET: 's', DATABASE_PASSWORD: 'p' })).toThrow(
        /JWT_REFRESH_SECRET/,
      );
    });

    it('démarre quand les secrets sont présents', () => {
      expect(() =>
        build({
          JWT_SECRET: 's',
          JWT_REFRESH_SECRET: 'r',
          DATABASE_PASSWORD: 'p',
        }),
      ).not.toThrow();
    });
  });
});
