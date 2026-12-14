import { AidType } from '../aid/aid.types';
import { NeedCategory } from '../family/entities/family-need.entity';
import { computeVulnerabilityScore } from '../common/vulnerability-score';

/**
 * Moteur de recommandation explicable : fonctions pures, sans accès base ni horloge.
 *
 * Chaque proposition d'aide (un type d'aide) reçoit un score sur 100 qui est la somme de
 * quatre facteurs. Chaque facteur a un poids (les points maximum qu'il peut apporter) et une
 * valeur normalisée entre 0 et 1 ; sa contribution est `poids × valeur`.
 */

export const FACTOR_WEIGHTS = {
  need: 40,
  vulnerability: 20,
  recency: 25,
  stock: 15,
} as const;

export type FactorKey = keyof typeof FACTOR_WEIGHTS;

/** Priorité maximale d'un besoin (FamilyNeed.priority va de 1 à 5). */
export const MAX_NEED_PRIORITY = 5;
/** Score de vulnérabilité à partir duquel le facteur est saturé. */
export const VULNERABILITY_SATURATION = 10;
/** Nombre de jours sans aide d'un type au bout duquel le facteur de récence est saturé. */
export const RECENCY_SATURATION_DAYS = 60;
/** Fenêtre utilisée pour compter les aides récentes dans les explications. */
export const RECENT_WINDOW_DAYS = 90;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface EngineFamily {
  numberOfMembers?: number | null;
  containsDisabledMember?: boolean | null;
  containsElderlyMember?: boolean | null;
  containspupilMember?: boolean | null;
}

export interface EngineNeed {
  category: NeedCategory;
  priority: number;
}

export interface HistoryEntry {
  aidType: AidType;
  quantity: number;
  receivedAt: Date;
}

export interface StockEntry {
  aidId: string;
  name: string;
  aidType: AidType;
  quantity: number;
  depositId: string | null;
  depositName: string | null;
}

export interface ExplainedFactor {
  key: FactorKey;
  label: string;
  /** Points maximum que ce facteur peut apporter. */
  weight: number;
  /** Valeur normalisée entre 0 et 1. */
  value: number;
  /** Points réellement apportés : poids × valeur. */
  contribution: number;
  reason: string;
}

export interface AidProposal {
  rank: number;
  aidType: AidType;
  /** Somme des contributions, sur 100. */
  score: number;
  suggestedQuantity: number;
  /** Faux quand aucun stock de ce type n'est disponible dans les dépôts. */
  available: boolean;
  coveredNeeds: NeedCategory[];
  factors: ExplainedFactor[];
  /** Raisons de chaque facteur, dans l'ordre des facteurs. */
  reasons: string[];
  /** Articles en stock pouvant servir cette proposition, du plus fourni au moins fourni. */
  stockOptions: StockEntry[];
}

export interface RecommendationResult {
  vulnerabilityScore: number;
  weights: typeof FACTOR_WEIGHTS;
  proposals: AidProposal[];
  /** Renseigné quand aucune proposition n'a pu être faite. */
  note: string | null;
}

export const NEED_LABELS: Record<NeedCategory, string> = {
  [NeedCategory.FOOD]: 'Alimentation',
  [NeedCategory.SHELTER]: 'Logement',
  [NeedCategory.EDUCATION]: 'Éducation',
  [NeedCategory.MEDICAL]: 'Santé',
  [NeedCategory.FINANCIAL]: 'Aide financière',
  [NeedCategory.EMPLOYMENT]: 'Emploi',
  [NeedCategory.OTHER]: 'Autre',
};

export const AID_TYPE_LABELS: Record<AidType, string> = {
  [AidType.FOOD]: 'alimentaire',
  [AidType.MEDICINE]: 'médicale',
  [AidType.FINANCIAL]: 'financière',
  [AidType.SOCIAL]: 'sociale',
  [AidType.OTHER]: 'autre',
};

/** Types d'aide susceptibles de répondre à une catégorie de besoin. */
export function aidTypesForNeed(category: NeedCategory): AidType[] {
  switch (category) {
    case NeedCategory.FOOD:
      return [AidType.FOOD];
    case NeedCategory.MEDICAL:
      return [AidType.MEDICINE];
    case NeedCategory.FINANCIAL:
      return [AidType.FINANCIAL];
    case NeedCategory.EDUCATION:
      return [AidType.SOCIAL];
    case NeedCategory.SHELTER:
      return [AidType.OTHER, AidType.FINANCIAL];
    case NeedCategory.EMPLOYMENT:
      return [AidType.OTHER, AidType.SOCIAL];
    case NeedCategory.OTHER:
    default:
      return [AidType.OTHER];
  }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

const clampPriority = (priority: number) =>
  Math.min(
    MAX_NEED_PRIORITY,
    Math.max(1, Math.round(Number.isFinite(priority) ? priority : 1)),
  );

export function needValue(priority: number) {
  return clampPriority(priority) / MAX_NEED_PRIORITY;
}

export function vulnerabilityValue(score: number) {
  return clamp01(score / VULNERABILITY_SATURATION);
}

/** `daysSinceLastAid` vaut null quand la famille n'a jamais reçu ce type d'aide. */
export function recencyValue(daysSinceLastAid: number | null) {
  if (daysSinceLastAid === null) return 1;
  return clamp01(daysSinceLastAid / RECENCY_SATURATION_DAYS);
}

export function stockValue(available: number, needed: number) {
  if (needed <= 0) return available > 0 ? 1 : 0;
  return clamp01(available / needed);
}

/** Une unité par personne, modulée par la priorité (3/5 = une unité par personne). */
export function suggestedQuantity(
  numberOfMembers: number | null | undefined,
  priority: number,
) {
  const members = Math.max(1, numberOfMembers ?? 1);
  return Math.max(1, Math.ceil((members * clampPriority(priority)) / 3));
}

function vulnerabilityDetails(family: EngineFamily) {
  const parts: string[] = [
    `${Math.max(0, family.numberOfMembers ?? 0)} membre(s)`,
  ];
  if (family.containsDisabledMember)
    parts.push('membre en situation de handicap');
  if (family.containsElderlyMember) parts.push('personne âgée');
  if (family.containspupilMember) parts.push('enfant scolarisé');
  return parts.join(', ');
}

function daysBetween(from: Date, to: Date) {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY));
}

function makeFactor(
  key: FactorKey,
  label: string,
  value: number,
  reason: string,
): ExplainedFactor {
  const weight = FACTOR_WEIGHTS[key];
  const rounded = round2(value);
  return {
    key,
    label,
    weight,
    value: rounded,
    contribution: round1(weight * rounded),
    reason,
  };
}

export function buildRecommendation(input: {
  family: EngineFamily;
  needs: EngineNeed[];
  history: HistoryEntry[];
  stock: StockEntry[];
  now: Date;
}): RecommendationResult {
  const { family, needs, history, stock, now } = input;
  const vulnerabilityScore = computeVulnerabilityScore({
    numberOfMembers: family.numberOfMembers,
    containsDisabledMember: family.containsDisabledMember,
    containsElderlyMember: family.containsElderlyMember,
    containspupilMember: family.containspupilMember,
  });

  if (needs.length === 0) {
    return {
      vulnerabilityScore,
      weights: FACTOR_WEIGHTS,
      proposals: [],
      note: "Aucun besoin n'est enregistré pour cette famille : renseignez ses besoins pour obtenir des propositions.",
    };
  }

  // Besoins regroupés par type d'aide qui peut y répondre
  const byAidType = new Map<AidType, EngineNeed[]>();
  for (const need of needs) {
    for (const aidType of aidTypesForNeed(need.category)) {
      byAidType.set(aidType, [...(byAidType.get(aidType) ?? []), need]);
    }
  }

  const proposals = Array.from(byAidType.entries()).map(
    ([aidType, matchingNeeds]) => {
      const priority = Math.max(
        ...matchingNeeds.map((n) => clampPriority(n.priority)),
      );
      const coveredNeeds = Array.from(
        new Set(matchingNeeds.map((n) => n.category)),
      );
      const typeLabel = AID_TYPE_LABELS[aidType];

      // Facteur 1 : besoins déclarés
      const needFactor = makeFactor(
        'need',
        'Besoin déclaré',
        needValue(priority),
        `${coveredNeeds.map((c) => `« ${NEED_LABELS[c]} »`).join(', ')} : priorité ${priority}/${MAX_NEED_PRIORITY}.`,
      );

      // Facteur 2 : vulnérabilité de la famille
      const vulnerabilityFactor = makeFactor(
        'vulnerability',
        'Vulnérabilité',
        vulnerabilityValue(vulnerabilityScore),
        `Score de vulnérabilité ${vulnerabilityScore} (saturé à ${VULNERABILITY_SATURATION}) : ${vulnerabilityDetails(family)}.`,
      );

      // Facteur 3 : date et type des aides déjà reçues
      const received = history
        .filter((h) => h.aidType === aidType)
        .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
      const lastReceived = received[0]?.receivedAt ?? null;
      const daysSince = lastReceived ? daysBetween(lastReceived, now) : null;
      const recentCount = received.filter(
        (h) => daysBetween(h.receivedAt, now) <= RECENT_WINDOW_DAYS,
      ).length;
      const recencyReason =
        daysSince === null
          ? `Aucune aide de type « ${typeLabel} » reçue jusqu'ici.`
          : `Dernière aide de type « ${typeLabel} » il y a ${daysSince} jour(s) ; ${recentCount} aide(s) de ce type sur les ${RECENT_WINDOW_DAYS} derniers jours` +
            (daysSince >= RECENCY_SATURATION_DAYS
              ? ' : le délai est suffisant.'
              : ` : récemment servie (saturation à ${RECENCY_SATURATION_DAYS} jours).`);
      const recencyFactor = makeFactor(
        'recency',
        'Aides déjà reçues',
        recencyValue(daysSince),
        recencyReason,
      );

      // Facteur 4 : stock des dépôts
      const quantity = suggestedQuantity(family.numberOfMembers, priority);
      const stockOptions = stock
        .filter((s) => s.aidType === aidType && s.quantity > 0)
        .sort((a, b) => b.quantity - a.quantity);
      const available = stockOptions.reduce((sum, s) => sum + s.quantity, 0);
      const best = stockOptions[0];
      const stockReason =
        available === 0
          ? `Aucun stock d'aide de type « ${typeLabel} » dans les dépôts : à réapprovisionner avant distribution.`
          : `${available} unité(s) en stock pour ${quantity} suggérée(s)` +
            (best
              ? `, dont ${best.quantity} « ${best.name} »${best.depositName ? ` (${best.depositName})` : ''}`
              : '') +
            (available < quantity
              ? ' : stock insuffisant pour couvrir la quantité suggérée.'
              : '.');
      const stockFactor = makeFactor(
        'stock',
        'Stock des dépôts',
        stockValue(available, quantity),
        stockReason,
      );

      const factors = [
        needFactor,
        vulnerabilityFactor,
        recencyFactor,
        stockFactor,
      ];
      return {
        aidType,
        score: round1(factors.reduce((sum, f) => sum + f.contribution, 0)),
        suggestedQuantity: quantity,
        available: available > 0,
        coveredNeeds,
        factors,
        reasons: factors.map((f) => f.reason),
        stockOptions: stockOptions.slice(0, 3),
      };
    },
  );

  proposals.sort(
    (a, b) => b.score - a.score || a.aidType.localeCompare(b.aidType),
  );

  return {
    vulnerabilityScore,
    weights: FACTOR_WEIGHTS,
    proposals: proposals.map((p, i) => ({ rank: i + 1, ...p })),
    note: null,
  };
}
