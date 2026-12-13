import { Test, TestingModule } from '@nestjs/testing';
import { VisitService } from './visit.service';
import { repositoryProvider } from '../testing/mock-repository';
import { Visit } from './entities/visit.entity';
import { Family } from '../family/entities/family.entity';
import { User } from '../user/entities/user.entity';
import { LocationService } from '../location/location.service';
import { StatsService } from '../dashboard/stats.service';
import { VisitTasksService } from './visit-tasks.service';

describe('VisitService', () => {
  let service: VisitService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisitService,
        repositoryProvider(Visit),
        repositoryProvider(Family),
        repositoryProvider(User),
        { provide: LocationService, useValue: {} },
        { provide: StatsService, useValue: {} },
        { provide: VisitTasksService, useValue: {} },
      ],
    }).compile();

    service = module.get<VisitService>(VisitService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
