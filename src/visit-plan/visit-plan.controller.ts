import { Controller, Get, Query } from '@nestjs/common';
import { VisitPlanService } from './visit-plan.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('visit-plan')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class VisitPlanController {
  constructor(private readonly visitPlanService: VisitPlanService) {}

  @Get()
  getPlan(
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    const latitude = lat ? parseFloat(lat) : undefined;
    const longitude = lng ? parseFloat(lng) : undefined;
    return this.visitPlanService.generatePlan(latitude, longitude);
  }
}
