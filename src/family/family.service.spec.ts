import { Test, TestingModule } from '@nestjs/testing';
import { FamilyService } from './family.service';
import { repositoryProvider } from '../testing/mock-repository';
import { Family } from './entities/family.entity';
import { FamilyNeed } from './entities/family-need.entity';
import { Location } from '../location/entities/location.entity';
import { AidDistribution } from '../aid-distribution/entities/aid-distribution.entity';
import { LocationService } from '../location/location.service';

describe('FamilyService', () => {
  let service: FamilyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FamilyService,
        repositoryProvider(Family),
        repositoryProvider(Location),
        repositoryProvider(FamilyNeed),
        repositoryProvider(AidDistribution),
        { provide: LocationService, useValue: {} },
      ],
    }).compile();

    service = module.get<FamilyService>(FamilyService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
