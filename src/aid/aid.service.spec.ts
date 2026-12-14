import { Test, TestingModule } from '@nestjs/testing';
import { AidService } from './aid.service';
import { repositoryProvider } from '../testing/mock-repository';
import { Aid } from './entities/aid.entity';
import { Deposit } from '../deposit/entities/deposit.entity';
import { StatsService } from '../dashboard/stats.service';

describe('AidService', () => {
  let service: AidService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AidService,
        repositoryProvider(Aid),
        repositoryProvider(Deposit),
        { provide: StatsService, useValue: {} },
      ],
    }).compile();

    service = module.get<AidService>(AidService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
