import { Test, TestingModule } from '@nestjs/testing';
import { LocationService } from './location.service';
import { repositoryProvider } from '../testing/mock-repository';
import { CityBoundary } from './entities/city-boundary.entity';
import { ConfigService } from '../config/config.service';

describe('LocationService', () => {
  let service: LocationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LocationService,
        repositoryProvider(CityBoundary),
        { provide: ConfigService, useValue: {} },
      ],
    }).compile();

    service = module.get<LocationService>(LocationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
