import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Family } from '../family/entities/family.entity';
import { AidDistribution } from '../aid-distribution/entities/aid-distribution.entity';
import { Aid } from '../aid/entities/aid.entity';
import { AidType } from '../aid/aid.types';
import {
  buildRecommendation,
  HistoryEntry,
  StockEntry,
} from './recommendation-engine';

@Injectable()
export class AiRecommendationService {
  /** Nombre maximum de distributions relues pour reconstituer l'historique d'une famille. */
  private static readonly HISTORY_LIMIT = 200;

  constructor(
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(AidDistribution)
    private readonly aidDistRepo: Repository<AidDistribution>,
    @InjectRepository(Aid)
    private readonly aidRepo: Repository<Aid>,
  ) {}

  /** `now` est injectable pour rendre le calcul reproductible en test. */
  async getRecommendations(familyId: string, now: Date = new Date()) {
    const family = await this.familyRepo.findOne({
      where: { id: familyId },
      relations: ['needs'],
    });
    if (!family) {
      throw new NotFoundException('Family not found');
    }

    const [history, stock] = await Promise.all([
      this.loadHistory(familyId),
      this.loadStock(),
    ]);

    const result = buildRecommendation({
      family,
      needs: family.needs ?? [],
      history,
      stock,
      now,
    });

    return {
      familyId: family.id,
      familyName: family.lastName,
      generatedAt: now.toISOString(),
      ...result,
    };
  }

  /**
   * Aides reçues par la famille : distributions qui lui sont rattachées directement, ou, quand
   * la distribution n'a pas de famille, celles faites lors d'une visite à laquelle elle participe.
   */
  private async loadHistory(familyId: string): Promise<HistoryEntry[]> {
    const distributions = await this.aidDistRepo
      .createQueryBuilder('distribution')
      .leftJoinAndSelect('distribution.aid', 'aid')
      .leftJoin('distribution.visit', 'visit')
      .leftJoin('visit.families', 'visitFamily')
      .where('distribution.deletedAt IS NULL')
      .andWhere(
        '(distribution.familyId = :familyId OR (distribution.familyId IS NULL AND visitFamily.id = :familyId))',
        { familyId },
      )
      .orderBy('distribution.createdAt', 'DESC')
      .limit(AiRecommendationService.HISTORY_LIMIT)
      .getMany();

    return distributions.map((d) => ({
      aidType: d.aid?.type ?? AidType.OTHER,
      quantity: d.quantity ?? 0,
      receivedAt: d.createdAt,
    }));
  }

  /** Articles en stock (quantité > 0) avec le dépôt qui les contient. */
  private async loadStock(): Promise<StockEntry[]> {
    const aids = await this.aidRepo.find({
      where: { quantity: MoreThan(0) },
      relations: ['deposit'],
    });
    return aids.map((aid) => ({
      aidId: aid.id,
      name: aid.name,
      aidType: aid.type,
      quantity: aid.quantity,
      depositId: aid.deposit?.id ?? null,
      depositName: aid.deposit?.name ?? null,
    }));
  }
}
