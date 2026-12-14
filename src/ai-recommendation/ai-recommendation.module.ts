import { Module } from '@nestjs/common';
import { AiRecommendationService } from './ai-recommendation.service';
import { AiRecommendationController } from './ai-recommendation.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Family } from '../family/entities/family.entity';
import { AidDistribution } from '../aid-distribution/entities/aid-distribution.entity';
import { Aid } from '../aid/entities/aid.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Family, AidDistribution, Aid])],
  controllers: [AiRecommendationController],
  providers: [AiRecommendationService],
})
export class AiRecommendationModule {}
