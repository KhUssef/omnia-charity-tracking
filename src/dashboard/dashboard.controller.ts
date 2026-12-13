import { Controller, Get, Param, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { StatsService } from './stats.service';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly service: DashboardService,
    private readonly statsService: StatsService,
  ) {}

  // Stats aggregated (for frontend DashboardPage)
  @Public()
  @Get('stats')
  getStats() {
    return this.service.getStats();
  }

  // Heatmaps
  @Public()
  @Get('heatmap/families')
  getFamiliesHeatmap() {
    return this.service.familiesHeatmap();
  }

  @Public()
  @Get('heatmap/visits')
  getVisitsHeatmap() {
    return this.service.visitsHeatmap();
  }

  @Public()
  @Get('families/heatmap')
  getRegionalFamilyHeatmap() {
    return this.statsService.getNeedyFamiliesHeatmap();
  }

  @Public()
  @Get('visits/heatmap')
  getVisitRegionHeatmap() {
    return this.statsService.getVisitRegionHeatmap();
  }

  // Cities
  @Public()
  @Get('cities/families')
  getFamiliesByCity() {
    return this.service.familiesByCity();
  }

  @Public()
  @Get('cities/visits')
  getVisitsByCity() {
    return this.service.visitsByCity();
  }

  @Public()
  @Get('cities/aids/heatmap')
  getAidCityHeatmap() {
    return this.service.aidCityHeatmap();
  }

  @Public()
  @Get('cities/active/count')
  getActiveCitiesCount() {
    return this.service.activeCitiesCount();
  }

  // Time
  @Public()
  @Get('time/families')
  getFamiliesOverTime(@Query('months') months?: string) {
    const parsed = months ? Number.parseInt(months, 10) : undefined;
    return this.service.familiesOverTime(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Public()
  @Get('time/visits')
  getVisitsOverTime(@Query('months') months?: string) {
    const parsed = months ? Number.parseInt(months, 10) : undefined;
    return this.service.visitsOverTime(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Public()
  @Get('time/needy-comparison')
  needyComparison(@Query('months') months?: string) {
    const parsed = months ? Number.parseInt(months, 10) : undefined;
    return this.service.needyComparison(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  // Aids
  @Public()
  @Get('aids/pie')
  getAidPie(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.service.aidPie(Number.isNaN(parsed) ? undefined : parsed);
  }

  @Public()
  @Get('aids/city/:city/top/:n')
  getAidTopByCity(@Param('city') city: string, @Param('n') n: string) {
    const parsed = Number.parseInt(n, 10);
    return this.service.topAidByCity(
      city,
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Public()
  @Get('aids/frequency')
  getAidFrequency() {
    return this.service.aidFrequency();
  }

  @Public()
  @Get('aids/financial/total-distributed')
  getTotalFinancialAidDistributed() {
    return this.service.totalFinancialAidDistributed();
  }

  @Public()
  @Get('aids/type-breakdown')
  getAidTypeBreakdown(
    @Query('region') region?: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.statsService.getAidTypeBreakdown(
      region,
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Public()
  @Get('aids/type-breakdown/by-region')
  getAidTypeBreakdownByRegion(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.statsService.getAidTypeBreakdownByRegion(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  // Families
  @Public()
  @Get('families/count')
  getFamiliesCount() {
    return this.service.totalFamiliesCount();
  }

  @Public()
  @Get('families/histogram')
  getFamilyHistogram(@Query('months') months?: string) {
    const value = months ? Number.parseInt(months, 10) : undefined;
    return this.statsService.getNeedyFamiliesHistogram(
      Number.isNaN(value) ? undefined : value,
    );
  }

  @Public()
  @Get('families/size-distribution')
  sizeDistribution() {
    return this.service.familySizeDistribution();
  }

  @Roles([UserRole.ADMIN])
  @Get('families/vulnerability-profile')
  vulnerabilityProfile() {
    return this.service.vulnerabilityProfile();
  }

  // Visits
  @Public()
  @Get('visits/count')
  getVisitsCount() {
    return this.service.totalVisitsCount();
  }

  @Public()
  @Get('visits/timeline')
  getVisitTimeline(@Query('months') months?: string) {
    const parsed = months ? Number.parseInt(months, 10) : undefined;
    return this.statsService.getVisitTimeline(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Public()
  @Get('visits/completion-rate')
  completionRate() {
    return this.service.completionRate();
  }

  // Deposits
  @Public()
  @Get('deposits/summary')
  getDepositSummary() {
    return this.statsService.getDepositUtilizationSummary();
  }

  @Roles([UserRole.ADMIN])
  @Get('deposits/:id/history')
  getDepositHistory(@Param('id') id: string, @Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.statsService.getDepositHistory(
      id,
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  // Users
  @Roles([UserRole.ADMIN])
  @Get('users/activity')
  userActivity() {
    return this.service.userActivity();
  }

  // AI
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  @Get('ai/risk-map')
  riskMap() {
    return this.service.riskMap();
  }

  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  @Get('ai/priority-families')
  priorityFamilies(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.service.priorityFamilies(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }
}
