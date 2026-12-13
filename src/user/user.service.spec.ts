import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserService } from './user.service';
import { User, UserRole } from './entities/user.entity';
import { Visit } from '../visit/entities/visit.entity';
import {
  MockRepository,
  mockRepository,
  repositoryProvider,
} from '../testing/mock-repository';

describe('UserService', () => {
  let service: UserService;
  let userRepo: MockRepository;
  let visitRepo: MockRepository;

  beforeEach(async () => {
    userRepo = mockRepository();
    visitRepo = mockRepository();
    userRepo.save.mockImplementation((entity) => Promise.resolve(entity));
    visitRepo.save.mockImplementation((entity) => Promise.resolve(entity));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        repositoryProvider(User, userRepo),
        repositoryProvider(Visit, visitRepo),
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('assignUserToVisit', () => {
    const makeUser = (): User =>
      ({
        id: 'user-1',
        name: 'Amel',
        role: UserRole.EMPLOYEE,
        currentVisit: null,
      }) as User;
    const makeVisit = (overrides: Partial<Visit> = {}): Visit =>
      ({
        id: 'visit-1',
        isActive: false,
        isCompleted: true,
        users: [],
        ...overrides,
      }) as Visit;

    it('refuse un utilisateur inconnu (404) sans toucher aux visites', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.assignUserToVisit('ghost', 'visit-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(visitRepo.findOne).not.toHaveBeenCalled();
      expect(visitRepo.save).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('refuse une visite inconnue (404) sans rien enregistrer', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      visitRepo.findOne.mockResolvedValue(null);

      await expect(
        service.assignUserToVisit('user-1', 'ghost'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(visitRepo.save).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it("ajoute l'utilisateur à la visite, l'active et la marque non terminée", async () => {
      const user = makeUser();
      const visit = makeVisit();
      userRepo.findOne.mockResolvedValue(user);
      visitRepo.findOne.mockResolvedValue(visit);
      visitRepo.find.mockResolvedValue([]);

      const result = await service.assignUserToVisit('user-1', 'visit-1');

      expect(result.users).toEqual([user]);
      expect(result.isActive).toBe(true);
      expect(result.isCompleted).toBe(false);
      expect(visitRepo.save).toHaveBeenCalledWith(visit);
    });

    it("renseigne la visite courante de l'utilisateur et l'enregistre", async () => {
      const user = makeUser();
      const visit = makeVisit();
      userRepo.findOne.mockResolvedValue(user);
      visitRepo.findOne.mockResolvedValue(visit);
      visitRepo.find.mockResolvedValue([]);

      await service.assignUserToVisit('user-1', 'visit-1');

      expect(user.currentVisit).toBe(visit);
      expect(userRepo.save).toHaveBeenCalledWith(user);
    });

    it("désactive les autres visites actives de l'utilisateur avant l'affectation", async () => {
      const user = makeUser();
      const previous = makeVisit({
        id: 'old-visit',
        isActive: true,
        isCompleted: false,
      });
      userRepo.findOne.mockResolvedValue(user);
      visitRepo.findOne.mockResolvedValue(makeVisit());
      visitRepo.find.mockResolvedValue([previous]);

      await service.assignUserToVisit('user-1', 'visit-1');

      expect(visitRepo.find).toHaveBeenCalledWith({
        where: { isActive: true, users: { id: 'user-1' } },
      });
      expect(previous.isActive).toBe(false);
      expect(visitRepo.save).toHaveBeenCalledWith(previous);
      expect(visitRepo.save.mock.calls[0][0]).toBe(previous);
    });

    it("n'ajoute pas deux fois l'utilisateur à une visite où il figure déjà", async () => {
      const user = makeUser();
      const visit = makeVisit({ users: [user] });
      userRepo.findOne.mockResolvedValue(user);
      visitRepo.findOne.mockResolvedValue(visit);
      visitRepo.find.mockResolvedValue([]);

      const result = await service.assignUserToVisit('user-1', 'visit-1');

      expect(result.users).toHaveLength(1);
    });

    it('conserve les autres participants de la visite', async () => {
      const other = { id: 'user-2' } as User;
      const visit = makeVisit({ users: [other] });
      userRepo.findOne.mockResolvedValue(makeUser());
      visitRepo.findOne.mockResolvedValue(visit);
      visitRepo.find.mockResolvedValue([]);

      const result = await service.assignUserToVisit('user-1', 'visit-1');

      expect(result.users.map((u) => u.id)).toEqual(['user-2', 'user-1']);
    });

    it("gère une visite chargée sans liste d'utilisateurs", async () => {
      const visit = makeVisit();
      (visit as any).users = undefined;
      userRepo.findOne.mockResolvedValue(makeUser());
      visitRepo.findOne.mockResolvedValue(visit);
      visitRepo.find.mockResolvedValue([]);

      const result = await service.assignUserToVisit('user-1', 'visit-1');

      expect(result.users.map((u) => u.id)).toEqual(['user-1']);
    });

    it('charge la visite avec ses utilisateurs', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      visitRepo.findOne.mockResolvedValue(makeVisit());
      visitRepo.find.mockResolvedValue([]);

      await service.assignUserToVisit('user-1', 'visit-1');

      expect(visitRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'visit-1' },
        relations: ['users'],
      });
    });
  });

  describe('joinVisitForUser', () => {
    it("délègue à assignUserToVisit avec l'utilisateur connecté", async () => {
      const spy = jest
        .spyOn(service, 'assignUserToVisit')
        .mockResolvedValue({ id: 'visit-1' } as Visit);

      const result = await service.joinVisitForUser('user-1', 'visit-1');

      expect(spy).toHaveBeenCalledWith('user-1', 'visit-1');
      expect(result).toEqual({ id: 'visit-1' });
    });
  });

  describe('getCurrentVisitForUser', () => {
    it('renvoie null quand aucune visite courante', async () => {
      userRepo.findOne.mockResolvedValue({ id: 'user-1', currentVisit: null });

      await expect(
        service.getCurrentVisitForUser('user-1'),
      ).resolves.toBeNull();
      expect(visitRepo.findOne).not.toHaveBeenCalled();
    });

    it('refuse un utilisateur inconnu (404)', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.getCurrentVisitForUser('ghost'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('createEmployee', () => {
    const dto = {
      name: 'Sami',
      email: 'sami@omnia.org',
      password: 'Str0ng-Password',
      phone: '20123456',
    };

    beforeEach(() => {
      userRepo.create.mockImplementation((data) => ({ id: 'emp-1', ...data }));
    });

    it('crée un EMPLOYEE au mot de passe haché', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await service.createEmployee(dto);

      const created = userRepo.create.mock.calls[0][0];
      expect(created.role).toBe(UserRole.EMPLOYEE);
      expect(created.password).not.toBe(dto.password);
      expect(await bcrypt.compare(dto.password, created.password)).toBe(true);
    });

    it('ne renvoie ni le mot de passe ni le sel', async () => {
      userRepo.findOne.mockResolvedValue(null);

      const result = await service.createEmployee(dto);

      expect(result).not.toHaveProperty('password');
      expect(result).not.toHaveProperty('salt');
      expect(result).toMatchObject({
        id: 'emp-1',
        email: 'sami@omnia.org',
        role: UserRole.EMPLOYEE,
      });
    });

    it('refuse un email déjà utilisé (409)', async () => {
      userRepo.findOne.mockResolvedValue({ id: 'existing' });

      await expect(service.createEmployee(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(userRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('refuse un ancien mot de passe incorrect (400) sans rien enregistrer', async () => {
      userRepo.findOne.mockResolvedValue({
        id: 'user-1',
        password: await bcrypt.hash('old-password', 4),
      });

      await expect(
        service.changePassword('user-1', 'wrong', 'new-password'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('enregistre le nouveau mot de passe haché', async () => {
      const user = {
        id: 'user-1',
        password: await bcrypt.hash('old-password', 4),
        salt: 'old',
      };
      userRepo.findOne.mockResolvedValue(user);

      await expect(
        service.changePassword('user-1', 'old-password', 'new-password'),
      ).resolves.toEqual({
        success: true,
      });

      expect(user.password).not.toBe('new-password');
      expect(await bcrypt.compare('new-password', user.password)).toBe(true);
      expect(await bcrypt.compare('old-password', user.password)).toBe(false);
      expect(userRepo.save).toHaveBeenCalledWith(user);
    });

    it('refuse un utilisateur inconnu (404)', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.changePassword('ghost', 'a', 'b'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
