import { AidType } from '../aid/aid.types';
import { NeedCategory } from '../family/entities/family-need.entity';
import {
  FACTOR_WEIGHTS,
  RECENCY_SATURATION_DAYS,
  aidTypesForNeed,
  buildRecommendation,
  needValue,
  recencyValue,
  stockValue,
  suggestedQuantity,
  vulnerabilityValue,
  EngineFamily,
  EngineNeed,
  HistoryEntry,
  StockEntry,
} from './recommendation-engine';

const NOW = new Date('2026-06-30T12:00:00Z');
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

// 4 membres dont une personne âgée => score de vulnérabilité 5 (4 + 1)
const FAMILY: EngineFamily = {
  numberOfMembers: 4,
  containsElderlyMember: true,
};

const stock = (overrides: Partial<StockEntry> = {}): StockEntry => ({
  aidId: 'aid-1',
  name: 'Panier alimentaire',
  aidType: AidType.FOOD,
  quantity: 12,
  depositId: 'dep-1',
  depositName: 'Dépôt Tunis',
  ...overrides,
});

const received = (
  aidType: AidType,
  days: number,
  quantity = 5,
): HistoryEntry => ({
  aidType,
  quantity,
  receivedAt: daysAgo(days),
});

const run = (
  overrides: Partial<{
    family: EngineFamily;
    needs: EngineNeed[];
    history: HistoryEntry[];
    stock: StockEntry[];
  }> = {},
) =>
  buildRecommendation({
    family: FAMILY,
    needs: [{ category: NeedCategory.FOOD, priority: 4 }],
    history: [],
    stock: [stock()],
    now: NOW,
    ...overrides,
  });

const factor = (
  proposal: ReturnType<typeof run>['proposals'][number],
  key: string,
) => proposal.factors.find((f) => f.key === key)!;

describe('recommendation-engine', () => {
  describe('poids des facteurs', () => {
    it('totalisent 100 points', () => {
      expect(Object.values(FACTOR_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(
        100,
      );
    });
  });

  describe('fonctions de normalisation', () => {
    it.each([
      [1, 0.2],
      [3, 0.6],
      [5, 1],
    ])('needValue(%i) = %f', (priority, expected) => {
      expect(needValue(priority)).toBeCloseTo(expected);
    });

    it('needValue borne les priorités hors échelle', () => {
      expect(needValue(0)).toBeCloseTo(0.2);
      expect(needValue(-3)).toBeCloseTo(0.2);
      expect(needValue(9)).toBe(1);
      expect(needValue(NaN)).toBeCloseTo(0.2);
    });

    it('vulnerabilityValue sature à 10', () => {
      expect(vulnerabilityValue(5)).toBe(0.5);
      expect(vulnerabilityValue(10)).toBe(1);
      expect(vulnerabilityValue(25)).toBe(1);
      expect(vulnerabilityValue(0)).toBe(0);
    });

    it('recencyValue : 1 sans historique, croissant avec le délai, saturé à 60 jours', () => {
      expect(recencyValue(null)).toBe(1);
      expect(recencyValue(0)).toBe(0);
      expect(recencyValue(30)).toBe(0.5);
      expect(recencyValue(RECENCY_SATURATION_DAYS)).toBe(1);
      expect(recencyValue(400)).toBe(1);
    });

    it('stockValue : part du besoin couverte par le stock, plafonnée à 1', () => {
      expect(stockValue(0, 6)).toBe(0);
      expect(stockValue(3, 6)).toBe(0.5);
      expect(stockValue(6, 6)).toBe(1);
      expect(stockValue(60, 6)).toBe(1);
    });

    it.each([
      [4, 3, 4],
      [4, 5, 7],
      [4, 1, 2],
      [1, 1, 1],
      [0, 3, 1],
      [null, 3, 1],
    ])(
      'suggestedQuantity(%p membres, priorité %i) = %i',
      (members, priority, expected) => {
        expect(suggestedQuantity(members, priority)).toBe(expected);
      },
    );
  });

  describe('aidTypesForNeed', () => {
    it.each([
      [NeedCategory.FOOD, [AidType.FOOD]],
      [NeedCategory.MEDICAL, [AidType.MEDICINE]],
      [NeedCategory.FINANCIAL, [AidType.FINANCIAL]],
      [NeedCategory.EDUCATION, [AidType.SOCIAL]],
      [NeedCategory.SHELTER, [AidType.OTHER, AidType.FINANCIAL]],
      [NeedCategory.EMPLOYMENT, [AidType.OTHER, AidType.SOCIAL]],
      [NeedCategory.OTHER, [AidType.OTHER]],
    ])('%s -> %j', (category, expected) => {
      expect(aidTypesForNeed(category)).toEqual(expected);
    });
  });

  describe('buildRecommendation', () => {
    it('calcule un cas complet : besoin 32 + vulnérabilité 10 + jamais reçu 25 + stock 15 = 82', () => {
      const result = run();

      expect(result.vulnerabilityScore).toBe(5);
      expect(result.proposals).toHaveLength(1);
      const [proposal] = result.proposals;
      expect(proposal.aidType).toBe(AidType.FOOD);
      expect(proposal.rank).toBe(1);
      expect(factor(proposal, 'need').contribution).toBe(32);
      expect(factor(proposal, 'vulnerability').contribution).toBe(10);
      expect(factor(proposal, 'recency').contribution).toBe(25);
      expect(factor(proposal, 'stock').contribution).toBe(15);
      expect(proposal.score).toBe(82);
      expect(proposal.available).toBe(true);
      expect(result.note).toBeNull();
    });

    it('expose, pour chaque facteur, son poids, sa valeur, sa contribution et sa raison', () => {
      const [proposal] = run().proposals;

      expect(proposal.factors.map((f) => f.key)).toEqual([
        'need',
        'vulnerability',
        'recency',
        'stock',
      ]);
      for (const f of proposal.factors) {
        expect(f.weight).toBe(FACTOR_WEIGHTS[f.key]);
        expect(f.value).toBeGreaterThanOrEqual(0);
        expect(f.value).toBeLessThanOrEqual(1);
        expect(f.contribution).toBeCloseTo(f.weight * f.value, 1);
        expect(f.reason.length).toBeGreaterThan(10);
        expect(f.label.length).toBeGreaterThan(0);
      }
      expect(proposal.reasons).toEqual(proposal.factors.map((f) => f.reason));
    });

    it('le score est la somme des contributions et ne dépasse jamais 100', () => {
      const best = run({
        family: {
          numberOfMembers: 12,
          containsDisabledMember: true,
          containsElderlyMember: true,
          containspupilMember: true,
        },
        needs: [{ category: NeedCategory.FOOD, priority: 5 }],
        stock: [stock({ quantity: 500 })],
      });
      const [proposal] = best.proposals;

      expect(proposal.score).toBe(100);
      expect(
        proposal.factors.reduce((s, f) => s + f.contribution, 0),
      ).toBeCloseTo(proposal.score, 1);
    });

    describe('facteur besoin', () => {
      it.each([
        [1, 8],
        [3, 24],
        [5, 40],
      ])('priorité %i -> %f points', (priority, points) => {
        const [proposal] = run({
          needs: [{ category: NeedCategory.FOOD, priority }],
        }).proposals;
        expect(factor(proposal, 'need').contribution).toBe(points);
      });

      it('cite la catégorie et la priorité dans la raison', () => {
        const [proposal] = run().proposals;
        expect(factor(proposal, 'need').reason).toContain('Alimentation');
        expect(factor(proposal, 'need').reason).toContain('4/5');
      });
    });

    describe('facteur vulnérabilité', () => {
      it('augmente avec le score de la famille', () => {
        const low = run({ family: { numberOfMembers: 1 } }).proposals[0];
        const high = run({
          family: { numberOfMembers: 6, containsDisabledMember: true },
        }).proposals[0];

        expect(factor(low, 'vulnerability').contribution).toBe(2);
        expect(factor(high, 'vulnerability').contribution).toBe(14);
        expect(high.score).toBeGreaterThan(low.score);
      });

      it('sature à 20 points', () => {
        const [proposal] = run({
          family: {
            numberOfMembers: 20,
            containsDisabledMember: true,
            containsElderlyMember: true,
          },
        }).proposals;
        expect(factor(proposal, 'vulnerability').contribution).toBe(20);
      });

      it('détaille la composition de la famille dans la raison', () => {
        const [proposal] = run({
          family: {
            numberOfMembers: 5,
            containsDisabledMember: true,
            containspupilMember: true,
          },
        }).proposals;
        const reason = factor(proposal, 'vulnerability').reason;

        expect(reason).toContain('5 membre(s)');
        expect(reason).toContain('handicap');
        expect(reason).toContain('enfant scolarisé');
        expect(reason).not.toContain('personne âgée');
      });
    });

    describe('facteur aides déjà reçues', () => {
      it("donne tous les points quand aucune aide de ce type n'a été reçue", () => {
        const [proposal] = run().proposals;
        expect(factor(proposal, 'recency').contribution).toBe(25);
        expect(factor(proposal, 'recency').reason).toContain('Aucune aide');
      });

      it('pénalise une aide du même type reçue récemment', () => {
        const [proposal] = run({
          history: [received(AidType.FOOD, 6)],
        }).proposals;

        expect(factor(proposal, 'recency').value).toBe(0.1);
        expect(factor(proposal, 'recency').contribution).toBe(2.5);
        expect(factor(proposal, 'recency').reason).toContain(
          'il y a 6 jour(s)',
        );
        expect(factor(proposal, 'recency').reason).toContain('récemment');
      });

      it('redonne tous les points après 60 jours', () => {
        const [proposal] = run({
          history: [received(AidType.FOOD, 75)],
        }).proposals;
        expect(factor(proposal, 'recency').contribution).toBe(25);
        expect(factor(proposal, 'recency').reason).toContain('suffisant');
      });

      it("ignore les aides d'un autre type", () => {
        const [proposal] = run({
          history: [
            received(AidType.MEDICINE, 1),
            received(AidType.FINANCIAL, 2),
          ],
        }).proposals;
        expect(factor(proposal, 'recency').contribution).toBe(25);
      });

      it("retient l'aide la plus récente parmi plusieurs et compte celles des 90 derniers jours", () => {
        const [proposal] = run({
          history: [
            received(AidType.FOOD, 80),
            received(AidType.FOOD, 12),
            received(AidType.FOOD, 200),
          ],
        }).proposals;

        expect(factor(proposal, 'recency').reason).toContain(
          'il y a 12 jour(s)',
        );
        expect(factor(proposal, 'recency').reason).toContain(
          '2 aide(s) de ce type sur les 90 derniers jours',
        );
        expect(factor(proposal, 'recency').contribution).toBe(5);
      });

      it('ne traite pas une date dans le futur comme un nombre négatif', () => {
        const [proposal] = run({
          history: [received(AidType.FOOD, -3)],
        }).proposals;
        expect(factor(proposal, 'recency').contribution).toBe(0);
      });
    });

    describe('facteur stock', () => {
      it('donne tous les points quand le stock couvre la quantité suggérée', () => {
        const [proposal] = run({ stock: [stock({ quantity: 6 })] }).proposals;
        expect(proposal.suggestedQuantity).toBe(6);
        expect(factor(proposal, 'stock').contribution).toBe(15);
        expect(proposal.available).toBe(true);
      });

      it('donne une part proportionnelle quand le stock est insuffisant', () => {
        const [proposal] = run({ stock: [stock({ quantity: 3 })] }).proposals;
        expect(factor(proposal, 'stock').value).toBe(0.5);
        expect(factor(proposal, 'stock').contribution).toBe(7.5);
        expect(factor(proposal, 'stock').reason).toContain('insuffisant');
      });

      it('donne 0 point et marque la proposition indisponible sans stock', () => {
        const [proposal] = run({ stock: [] }).proposals;
        expect(factor(proposal, 'stock').contribution).toBe(0);
        expect(proposal.available).toBe(false);
        expect(proposal.stockOptions).toEqual([]);
        expect(factor(proposal, 'stock').reason).toContain('Aucun stock');
      });

      it("ignore le stock d'un autre type ou à quantité nulle", () => {
        const [proposal] = run({
          stock: [
            stock({ aidType: AidType.MEDICINE }),
            stock({ aidId: 'zero', quantity: 0 }),
          ],
        }).proposals;
        expect(proposal.available).toBe(false);
      });

      it('additionne le stock de plusieurs dépôts', () => {
        const [proposal] = run({
          stock: [
            stock({ aidId: 'a', quantity: 2, depositName: 'Nord' }),
            stock({ aidId: 'b', quantity: 4, depositName: 'Sud' }),
          ],
        }).proposals;

        expect(factor(proposal, 'stock').contribution).toBe(15);
        expect(factor(proposal, 'stock').reason).toContain(
          '6 unité(s) en stock',
        );
      });

      it('liste au plus 3 articles, du plus fourni au moins fourni, avec leur dépôt', () => {
        const [proposal] = run({
          stock: [1, 9, 4, 7].map((q) =>
            stock({ aidId: `a${q}`, quantity: q, depositName: `D${q}` }),
          ),
        }).proposals;

        expect(proposal.stockOptions.map((s) => s.quantity)).toEqual([9, 7, 4]);
        expect(factor(proposal, 'stock').reason).toContain('D9');
      });
    });

    describe('classement', () => {
      it('classe les propositions par score décroissant et numérote les rangs', () => {
        const { proposals } = run({
          needs: [
            { category: NeedCategory.MEDICAL, priority: 2 },
            { category: NeedCategory.FOOD, priority: 5 },
          ],
          stock: [
            stock(),
            stock({ aidId: 'm', aidType: AidType.MEDICINE, name: 'Insuline' }),
          ],
        });

        expect(proposals.map((p) => p.aidType)).toEqual([
          AidType.FOOD,
          AidType.MEDICINE,
        ]);
        expect(proposals.map((p) => p.rank)).toEqual([1, 2]);
        expect(proposals[0].score).toBeGreaterThan(proposals[1].score);
      });

      it('fait passer derrière une proposition sans stock à priorité égale', () => {
        const { proposals } = run({
          needs: [
            { category: NeedCategory.MEDICAL, priority: 3 },
            { category: NeedCategory.FOOD, priority: 3 },
          ],
          stock: [stock()],
        });

        expect(proposals[0].aidType).toBe(AidType.FOOD);
        expect(proposals[1].aidType).toBe(AidType.MEDICINE);
        expect(proposals[1].available).toBe(false);
      });

      it('fait passer derrière une proposition servie récemment à priorité égale', () => {
        const { proposals } = run({
          needs: [
            { category: NeedCategory.MEDICAL, priority: 3 },
            { category: NeedCategory.FOOD, priority: 3 },
          ],
          history: [received(AidType.FOOD, 3)],
          stock: [stock(), stock({ aidId: 'm', aidType: AidType.MEDICINE })],
        });

        expect(proposals[0].aidType).toBe(AidType.MEDICINE);
      });

      it("regroupe plusieurs besoins sur un même type d'aide avec la priorité la plus haute", () => {
        const { proposals } = run({
          needs: [
            { category: NeedCategory.SHELTER, priority: 2 },
            { category: NeedCategory.FINANCIAL, priority: 5 },
          ],
          stock: [
            stock({ aidType: AidType.FINANCIAL }),
            stock({ aidId: 'o', aidType: AidType.OTHER }),
          ],
        });

        const financial = proposals.find(
          (p) => p.aidType === AidType.FINANCIAL,
        )!;
        expect(financial.coveredNeeds).toEqual([
          NeedCategory.SHELTER,
          NeedCategory.FINANCIAL,
        ]);
        expect(factor(financial, 'need').contribution).toBe(40);
        expect(proposals.map((p) => p.aidType).sort()).toEqual([
          AidType.FINANCIAL,
          AidType.OTHER,
        ]);
      });

      it('donne le même résultat à entrées identiques et ne modifie pas ses entrées', () => {
        const input = {
          family: FAMILY,
          needs: [{ category: NeedCategory.FOOD, priority: 4 }],
          history: [received(AidType.FOOD, 80), received(AidType.FOOD, 12)],
          stock: [stock({ quantity: 2 }), stock({ aidId: 'b', quantity: 9 })],
          now: NOW,
        };
        const snapshot = JSON.stringify(input);

        const first = buildRecommendation(input);
        const second = buildRecommendation(input);

        expect(second).toEqual(first);
        expect(JSON.stringify(input)).toBe(snapshot);
      });
    });

    describe('sans besoin enregistré', () => {
      it('ne propose rien et explique pourquoi', () => {
        const result = run({ needs: [] });

        expect(result.proposals).toEqual([]);
        expect(result.note).toContain('Aucun besoin');
        expect(result.vulnerabilityScore).toBe(5);
      });
    });
  });
});
