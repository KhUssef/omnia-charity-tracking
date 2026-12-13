// Utilitaires de test : exclus du build (voir tsconfig.build.json).
import { getRepositoryToken } from '@nestjs/typeorm';
import type { EntityTarget, ObjectLiteral } from 'typeorm';

export type MockRepository = Record<
  | 'find'
  | 'findOne'
  | 'findOneBy'
  | 'findAndCount'
  | 'save'
  | 'create'
  | 'remove'
  | 'softRemove'
  | 'delete'
  | 'update'
  | 'count'
  | 'createQueryBuilder',
  jest.Mock
>;

export function mockRepository(): MockRepository {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    findAndCount: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    remove: jest.fn(),
    softRemove: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
}

// Provider Nest pour `@InjectRepository(entity)` : `{ provide: token, useValue: repo }`
export function repositoryProvider<T extends ObjectLiteral>(
  entity: EntityTarget<T>,
  repo: MockRepository = mockRepository(),
) {
  return { provide: getRepositoryToken(entity), useValue: repo };
}
