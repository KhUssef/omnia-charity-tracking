import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { AiRecommendationService } from './ai-recommendation.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('ai-recommendation')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class AiRecommendationController {
  constructor(private readonly aiService: AiRecommendationService) {}

  @Get(':familyId')
  async getRecommendation(@Param('familyId', ParseUUIDPipe) familyId: string) {
    return this.aiService.getRecommendations(familyId);
  }
}
