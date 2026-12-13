import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AiRecommendationService } from './ai-recommendation.service';
import { Family } from '../family/entities/family.entity';
import { NeedCategory } from '../family/entities/family-need.entity';
import { AidDistribution } from '../aid-distribution/entities/aid-distribution.entity';
import { Aid } from '../aid/entities/aid.entity';
import { AidType } from '../aid/aid.types';
import { FACTOR_WEIGHTS } from './recommendation-engine';
import {
  MockRepository,
  mockRepository,
  repositoryProvider,
} from '../testing/mock-repository';

const NOW = new Date('2026-06-30T12:00:00Z');
const FAMILY_ID = '3f1f5a0e-2b7c-4c1e-9d55-0a1b2c3d4e5f';

// Faux QueryBuilder chaîné qui mémorise les appels
function fakeQueryBuilder(result: unknown[]) {
  const qb: Record<string, jest.Mock> = {};
  for (const method of [
    'leftJoinAndSelect',
    'leftJoin',
    'where',
    'andWhere',
    'orderBy',
    'limit',
  ]) {
    qb[method] = jest.fn().mockReturnValue(qb);
  }
  qb.getMany = jest.fn().mockResolvedValue(result);
  return qb;
}

describe('AiRecommendationService', () => {
  let service: AiRecommendationService;
  let families: MockRepository;
  let distributions: MockRepository;
  let aids: MockRepository;

  const setup = (history: unknown[] = []) => {
    const qb = fakeQueryBuilder(history);
    distributions.createQueryBuilder.mockReturnValue(qb);
    return qb;
  };

  beforeEach(async () => {
    families = mockRepository();
    distributions = mockRepository();
    aids = mockRepository();
    aids.find.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiRecommendationService,
        repositoryProvider(Family, families),
        repositoryProvider(AidDistribution, distributions),
        repositoryProvider(Aid, aids),
      ],
    }).compile();

    service = module.get(AiRecommendationService);
  });

  it('lève une 404 pour une famille inconnue, sans interroger historique ni stock', async () => {
    families.findOne.mockResolvedValue(null);

    await expect(
      service.getRecommendations(FAMILY_ID, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(distributions.createQueryBuilder).not.toHaveBeenCalled();
    expect(aids.find).not.toHaveBeenCalled();
  });

  it('charge la famille avec ses besoins', async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      needs: [],
    });
    setup();

    await service.getRecommendations(FAMILY_ID, NOW);

    expect(families.findOne).toHaveBeenCalledWith({
      where: { id: FAMILY_ID },
      relations: ['needs'],
    });
  });

  it("renvoie l'identité de la famille, la date, les poids et une note sans besoin", async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      numberOfMembers: 3,
      needs: [],
    });
    setup();

    const result = await service.getRecommendations(FAMILY_ID, NOW);

    expect(result).toMatchObject({
      familyId: FAMILY_ID,
      familyName: 'Gharbi',
      generatedAt: NOW.toISOString(),
      weights: FACTOR_WEIGHTS,
      proposals: [],
    });
    expect(result.note).toContain('Aucun besoin');
  });

  it("n'expose plus l'ancienne recommandation codée en dur", async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      needs: [],
    });
    setup();

    const result = await service.getRecommendations(FAMILY_ID, NOW);

    expect(result).not.toHaveProperty('recommendation');
    expect(result).not.toHaveProperty('aidHistoryCount');
  });

  it('combine besoins, vulnérabilité, historique et stock en propositions expliquées', async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      numberOfMembers: 4,
      containsElderlyMember: true,
      needs: [
        { category: NeedCategory.FOOD, priority: 4 },
        { category: NeedCategory.MEDICAL, priority: 5 },
      ],
    });
    setup([
      {
        quantity: 3,
        createdAt: new Date('2026-06-20T12:00:00Z'),
        aid: { type: AidType.MEDICINE },
      },
    ]);
    aids.find.mockResolvedValue([
      {
        id: 'a1',
        name: 'Panier',
        type: AidType.FOOD,
        quantity: 20,
        deposit: { id: 'd1', name: 'Dépôt Tunis' },
      },
      {
        id: 'a2',
        name: 'Insuline',
        type: AidType.MEDICINE,
        quantity: 2,
        deposit: null,
      },
    ]);

    const result = await service.getRecommendations(FAMILY_ID, NOW);

    const food = result.proposals.find((p) => p.aidType === AidType.FOOD)!;
    const medicine = result.proposals.find(
      (p) => p.aidType === AidType.MEDICINE,
    )!;

    // Alimentation : jamais reçue, stock suffisant (20 >= 6)
    expect(food.factors.find((f) => f.key === 'recency')!.contribution).toBe(
      25,
    );
    expect(food.factors.find((f) => f.key === 'stock')!.contribution).toBe(15);
    expect(food.stockOptions[0]).toMatchObject({
      name: 'Panier',
      depositName: 'Dépôt Tunis',
    });
    // Santé : reçue il y a 10 jours, stock partiel (2 sur 7), sans dépôt associé
    expect(medicine.factors.find((f) => f.key === 'recency')!.reason).toContain(
      'il y a 10 jour(s)',
    );
    expect(
      medicine.factors.find((f) => f.key === 'recency')!.contribution,
    ).toBeCloseTo(4.3, 1);
    expect(medicine.factors.find((f) => f.key === 'stock')!.value).toBeCloseTo(
      0.29,
      2,
    );
    expect(medicine.stockOptions[0].depositName).toBeNull();
    expect(result.vulnerabilityScore).toBe(5);
  });

  it("utilise le type OTHER pour une distribution dont l'aide est absente", async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      numberOfMembers: 2,
      needs: [{ category: NeedCategory.OTHER, priority: 3 }],
    });
    setup([
      { quantity: 1, createdAt: new Date('2026-06-29T12:00:00Z'), aid: null },
    ]);

    const result = await service.getRecommendations(FAMILY_ID, NOW);

    const [proposal] = result.proposals;
    expect(proposal.aidType).toBe(AidType.OTHER);
    expect(proposal.factors.find((f) => f.key === 'recency')!.reason).toContain(
      'il y a 1 jour(s)',
    );
  });

  describe("requête d'historique", () => {
    beforeEach(() => {
      families.findOne.mockResolvedValue({
        id: FAMILY_ID,
        lastName: 'Gharbi',
        needs: [],
      });
    });

    it('rattache les distributions à la famille directement ou, à défaut, via ses visites', async () => {
      const qb = setup();

      await service.getRecommendations(FAMILY_ID, NOW);

      const [clause, params] = qb.andWhere.mock.calls[0];
      expect(clause).toContain('distribution.familyId = :familyId');
      expect(clause).toContain(
        'distribution.familyId IS NULL AND visitFamily.id = :familyId',
      );
      expect(params).toEqual({ familyId: FAMILY_ID });
      expect(qb.leftJoin).toHaveBeenCalledWith('distribution.visit', 'visit');
      expect(qb.leftJoin).toHaveBeenCalledWith('visit.families', 'visitFamily');
    });

    it('exclut les distributions supprimées, trie par date décroissante et borne le volume', async () => {
      const qb = setup();

      await service.getRecommendations(FAMILY_ID, NOW);

      expect(qb.where).toHaveBeenCalledWith('distribution.deletedAt IS NULL');
      expect(qb.orderBy).toHaveBeenCalledWith('distribution.createdAt', 'DESC');
      expect(qb.limit).toHaveBeenCalledWith(200);
    });
  });

  it('ne lit que les articles en stock, avec leur dépôt', async () => {
    families.findOne.mockResolvedValue({
      id: FAMILY_ID,
      lastName: 'Gharbi',
      needs: [],
    });
    setup();

    await service.getRecommendations(FAMILY_ID, NOW);

    const options = aids.find.mock.calls[0][0];
    expect(options.relations).toEqual(['deposit']);
    expect(options.where.quantity).toMatchObject({
      type: 'moreThan',
      value: 0,
    });
  });
});
