import { Test, TestingModule } from '@nestjs/testing';
import { AidDistributionService } from './aid-distribution.service';
import { repositoryProvider } from '../testing/mock-repository';
import { AidDistribution } from './entities/aid-distribution.entity';
import { Visit } from '../visit/entities/visit.entity';
import { User } from '../user/entities/user.entity';
import { Aid } from '../aid/entities/aid.entity';
import { Deposit } from '../deposit/entities/deposit.entity';
import { Family } from '../family/entities/family.entity';
import { StatsService } from '../dashboard/stats.service';

describe('AidDistributionService', () => {
  let service: AidDistributionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AidDistributionService,
        repositoryProvider(AidDistribution),
        repositoryProvider(Visit),
        repositoryProvider(User),
        repositoryProvider(Aid),
        repositoryProvider(Deposit),
        repositoryProvider(Family),
        { provide: StatsService, useValue: {} },
      ],
    }).compile();

    service = module.get<AidDistributionService>(AidDistributionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
