import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Aid } from '../src/aid/entities/aid.entity';
import { AidType } from '../src/aid/aid.types';
import { AidDistribution } from '../src/aid-distribution/entities/aid-distribution.entity';
import { Deposit } from '../src/deposit/entities/deposit.entity';
import { Family } from '../src/family/entities/family.entity';
import {
  FamilyNeed,
  NeedCategory,
} from '../src/family/entities/family-need.entity';
import { User, UserRole } from '../src/user/entities/user.entity';
import { Visit } from '../src/visit/entities/visit.entity';
import { createTestApp } from './utils/create-app';

const PASSWORD = 'E2e-Password-1';
const SUFFIX = `${Date.now()}`;
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000);

describe('Recommandation explicable (e2e, vraie base)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let token: string;

  const ids = {
    user: '',
    deposit: '',
    family: '',
    otherFamily: '',
    visit: '',
    aids: [] as string[],
    distributions: [] as string[],
  };

  const repo = <T extends object>(entity: new () => T) =>
    ds.getRepository(entity);

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);

    const user = await repo(User).save(
      repo(User).create({
        name: 'e2e reco',
        email: `e2e-reco-${SUFFIX}@test.local`,
        password: await bcrypt.hash(PASSWORD, 10),
        salt: 'x',
        role: UserRole.EMPLOYEE,
      }),
    );
    ids.user = user.id;
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    token = login.body.accessToken;

    const deposit = await repo(Deposit).save(
      repo(Deposit).create({ name: `Dépôt e2e ${SUFFIX}`, capacity: 1000 }),
    );
    ids.deposit = deposit.id;

    const family = await repo(Family).save(
      repo(Family).create({
        lastName: `Reco-${SUFFIX}`,
        address: '1 rue du Test',
        numberOfMembers: 4,
        containsElderlyMember: true,
      }),
    );
    const other = await repo(Family).save(
      repo(Family).create({
        lastName: `Autre-${SUFFIX}`,
        address: '2 rue du Test',
        numberOfMembers: 2,
      }),
    );
    ids.family = family.id;
    ids.otherFamily = other.id;

    await repo(FamilyNeed).save([
      repo(FamilyNeed).create({
        family,
        category: NeedCategory.FOOD,
        priority: 4,
      }),
      repo(FamilyNeed).create({
        family,
        category: NeedCategory.MEDICAL,
        priority: 5,
      }),
    ]);

    const food = await repo(Aid).save(
      repo(Aid).create({
        name: `Panier ${SUFFIX}`,
        type: AidType.FOOD,
        quantity: 30,
        deposit,
      }),
    );
    const medicineOutOfStock = await repo(Aid).save(
      repo(Aid).create({
        name: `Insuline ${SUFFIX}`,
        type: AidType.MEDICINE,
        quantity: 0,
        deposit,
      }),
    );
    ids.aids = [food.id, medicineOutOfStock.id];

    // Une visite à laquelle participent les deux familles
    const visit = await repo(Visit).save(
      repo(Visit).create({
        startDate: new Date(),
        families: [family, other],
      } as Partial<Visit>),
    );
    ids.visit = visit.id;

    const makeDistribution = async (
      data: Partial<AidDistribution>,
      createdAt: Date,
      softDelete = false,
    ) => {
      const saved = await repo(AidDistribution).save(
        repo(AidDistribution).create({ quantity: 3, ...data }),
      );
      await repo(AidDistribution).update(saved.id, { createdAt });
      if (softDelete) await repo(AidDistribution).softDelete(saved.id);
      ids.distributions.push(saved.id);
    };

    // 1. Alimentaire reçue il y a 5 jours via la visite (distribution sans famille) -> compte
    await makeDistribution({ aid: food, visit, family: null }, daysAgo(5));
    // 2. Alimentaire il y a 1 jour mais supprimée -> ne compte pas
    await makeDistribution(
      { aid: food, visit, family: null },
      daysAgo(1),
      true,
    );
    // 3. Médicale il y a 2 jours attribuée à l'AUTRE famille de la même visite -> ne compte pas
    await makeDistribution(
      { aid: medicineOutOfStock, visit, family: other },
      daysAgo(2),
    );
    // 4. Médicale il y a 100 jours attribuée directement à la famille, sans visite -> compte
    await makeDistribution(
      { aid: medicineOutOfStock, visit: null, family },
      daysAgo(100),
    );
  });

  afterAll(async () => {
    await ds
      .query('DELETE FROM visit_families_family WHERE visitId = ?', [ids.visit])
      .catch(() => undefined);
    if (ids.distributions.length)
      await repo(AidDistribution).delete(ids.distributions);
    await repo(Visit).delete(ids.visit);
    await repo(FamilyNeed).delete({ family: { id: ids.family } });
    if (ids.aids.length) await repo(Aid).delete(ids.aids);
    await repo(Family).delete([ids.family, ids.otherFamily]);
    await repo(Deposit).delete(ids.deposit);
    await repo(User).delete(ids.user);
    await app.close();
  });

  const get = (id: string) =>
    request(app.getHttpServer())
      .get(`/api/ai-recommendation/${id}`)
      .set('Authorization', `Bearer ${token}`);

  it('renvoie des propositions classées, avec raisons et poids de chaque facteur', async () => {
    const res = await get(ids.family);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      familyId: ids.family,
      vulnerabilityScore: 5,
    });
    expect(res.body.weights).toEqual({
      need: 40,
      vulnerability: 20,
      recency: 25,
      stock: 15,
    });
    expect(res.body.proposals.map((p: any) => p.aidType).sort()).toEqual([
      'FOOD',
      'MEDICINE',
    ]);

    for (const proposal of res.body.proposals) {
      expect(proposal.factors.map((f: any) => f.key)).toEqual([
        'need',
        'vulnerability',
        'recency',
        'stock',
      ]);
      for (const f of proposal.factors) {
        expect(typeof f.weight).toBe('number');
        expect(typeof f.contribution).toBe('number');
        expect(f.reason).toEqual(expect.any(String));
      }
      expect(proposal.score).toBeCloseTo(
        proposal.factors.reduce((s: number, f: any) => s + f.contribution, 0),
        1,
      );
    }
  });

  it('lit le stock réel : alimentaire disponible, médicale en rupture', async () => {
    const { body } = await get(ids.family);
    const food = body.proposals.find((p: any) => p.aidType === 'FOOD');
    const medicine = body.proposals.find((p: any) => p.aidType === 'MEDICINE');

    expect(food.available).toBe(true);
    expect(food.stockOptions[0]).toMatchObject({
      quantity: 30,
      depositName: `Dépôt e2e ${SUFFIX}`,
    });
    expect(medicine.available).toBe(false);
    expect(
      medicine.factors.find((f: any) => f.key === 'stock').contribution,
    ).toBe(0);
  });

  it("reconstitue l'historique via la visite, en ignorant les distributions supprimées", async () => {
    const { body } = await get(ids.family);
    const food = body.proposals.find((p: any) => p.aidType === 'FOOD');

    // 5 jours (visite) et non 1 jour (distribution supprimée)
    expect(food.factors.find((f: any) => f.key === 'recency').reason).toContain(
      'il y a 5 jour(s)',
    );
  });

  it("n'attribue pas à la famille les distributions faites pour une autre famille de la même visite", async () => {
    const { body } = await get(ids.family);
    const medicine = body.proposals.find((p: any) => p.aidType === 'MEDICINE');
    const recency = medicine.factors.find((f: any) => f.key === 'recency');

    // la dernière aide médicale de la famille date de 100 jours (directe), pas de 2 jours (autre famille)
    expect(recency.reason).toContain('il y a 100 jour(s)');
    expect(recency.contribution).toBe(25);
  });

  it('renvoie 404 pour une famille inconnue', async () => {
    const res = await get('3f1f5a0e-2b7c-4c1e-9d55-0a1b2c3d4e5f');
    expect(res.status).toBe(404);
  });

  it('renvoie 400 pour un identifiant invalide', async () => {
    expect((await get('pas-un-uuid')).status).toBe(400);
  });

  it("refuse l'accès sans token (401)", async () => {
    const res = await request(app.getHttpServer()).get(
      `/api/ai-recommendation/${ids.family}`,
    );
    expect(res.status).toBe(401);
  });
});
