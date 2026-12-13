import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { UnauthorizedException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { ConfigService } from '../config/config.service';
import { User, UserRole } from '../user/entities/user.entity';
import {
  MockRepository,
  mockRepository,
  repositoryProvider,
} from '../testing/mock-repository';

const ACCESS_SECRET = 'test-access-secret';
const REFRESH_SECRET = 'test-refresh-secret';

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;
  let users: MockRepository;

  const makeUser = async (overrides: Partial<User> = {}): Promise<User> =>
    ({
      id: 'user-1',
      name: 'Amel',
      email: 'amel@omnia.org',
      password: await bcrypt.hash('Correct-Horse-1', 4),
      salt: 'salt',
      role: UserRole.EMPLOYEE,
      ...overrides,
    }) as User;

  beforeEach(async () => {
    users = mockRepository();
    users.create.mockImplementation((data) => ({ id: 'new-id', ...data }));
    users.save.mockImplementation((entity) => Promise.resolve(entity));

    const module: TestingModule = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        repositoryProvider(User, users),
        {
          provide: ConfigService,
          useValue: {
            getJwtConfig: () => ({
              jwtSecret: ACCESS_SECRET,
              jwtExpiration: '1h',
              jwtRefreshSecret: REFRESH_SECRET,
              jwtRefreshExpiration: '7d',
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwt = module.get<JwtService>(JwtService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    const dto = {
      name: 'Nour',
      email: 'nour@omnia.org',
      password: 'Str0ng-Password',
    };

    it('crée un compte USER avec un mot de passe haché', async () => {
      users.findOne.mockResolvedValue(null);

      const result = await service.register(dto);

      const saved = users.save.mock.calls[0][0];
      expect(saved.role).toBe(UserRole.USER);
      expect(saved.password).not.toBe(dto.password);
      expect(await bcrypt.compare(dto.password, saved.password)).toBe(true);
      expect(result.user).toEqual({
        id: 'new-id',
        name: 'Nour',
        email: 'nour@omnia.org',
        role: UserRole.USER,
      });
    });

    it("ignore un rôle fourni par le client (pas d'élévation de privilèges)", async () => {
      users.findOne.mockResolvedValue(null);

      await service.register({ ...dto, role: UserRole.ADMIN } as any);

      expect(users.save.mock.calls[0][0].role).toBe(UserRole.USER);
    });

    it('ne renvoie jamais le mot de passe ni le sel', async () => {
      users.findOne.mockResolvedValue(null);

      const result = await service.register(dto);

      expect(JSON.stringify(result)).not.toMatch(/password|salt/i);
    });

    it('refuse un email déjà utilisé (409) sans rien enregistrer', async () => {
      users.findOne.mockResolvedValue(await makeUser());

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(users.save).not.toHaveBeenCalled();
    });

    it("normalise l'email (casse et espaces) pour pouvoir se reconnecter ensuite", async () => {
      users.findOne.mockResolvedValue(null);

      await service.register({ ...dto, email: '  Nour@Omnia.ORG ' });

      expect(users.findOne).toHaveBeenCalledWith({
        where: { email: 'nour@omnia.org' },
      });
      expect(users.save.mock.calls[0][0].email).toBe('nour@omnia.org');
    });

    it('émet des jetons valides pour le nouvel utilisateur', async () => {
      users.findOne.mockResolvedValue(null);

      const { accessToken, refreshToken } = await service.register(dto);

      expect(
        await jwt.verifyAsync(accessToken, { secret: ACCESS_SECRET }),
      ).toMatchObject({
        sub: 'new-id',
        role: UserRole.USER,
      });
      expect(
        await jwt.verifyAsync(refreshToken, { secret: REFRESH_SECRET }),
      ).toMatchObject({ sub: 'new-id' });
    });
  });

  describe('login', () => {
    it('renvoie les jetons et le profil sans secret pour de bons identifiants', async () => {
      const user = await makeUser();
      users.findOne.mockResolvedValue(user);

      const result = await service.login({
        email: 'amel@omnia.org',
        password: 'Correct-Horse-1',
      });

      expect(result.user).toEqual({
        id: 'user-1',
        name: 'Amel',
        email: 'amel@omnia.org',
        role: UserRole.EMPLOYEE,
      });
      expect(result.access_token).toBe(result.accessToken);
      expect(JSON.stringify(result)).not.toMatch(/password|salt/i);
    });

    it("met le rôle et le sujet dans le jeton d'accès", async () => {
      users.findOne.mockResolvedValue(await makeUser({ role: UserRole.ADMIN }));

      const { accessToken } = await service.login({
        email: 'amel@omnia.org',
        password: 'Correct-Horse-1',
      });

      expect(
        await jwt.verifyAsync(accessToken, { secret: ACCESS_SECRET }),
      ).toMatchObject({
        sub: 'user-1',
        username: 'amel@omnia.org',
        role: UserRole.ADMIN,
      });
    });

    it('refuse un mot de passe incorrect (401)', async () => {
      users.findOne.mockResolvedValue(await makeUser());

      await expect(
        service.login({ email: 'amel@omnia.org', password: 'wrong' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("refuse un email inconnu avec le même message qu'un mauvais mot de passe", async () => {
      users.findOne.mockResolvedValue(null);
      const unknown = await service
        .login({ email: 'ghost@omnia.org', password: 'x' })
        .catch((e) => e);

      users.findOne.mockResolvedValue(await makeUser());
      const wrongPassword = await service
        .login({ email: 'amel@omnia.org', password: 'x' })
        .catch((e) => e);

      expect(unknown).toBeInstanceOf(UnauthorizedException);
      expect(unknown.message).toBe(wrongPassword.message);
    });

    it("cherche l'utilisateur sans tenir compte de la casse ni des espaces", async () => {
      users.findOne.mockResolvedValue(await makeUser());

      await service.login({
        email: '  AMEL@Omnia.org ',
        password: 'Correct-Horse-1',
      });

      expect(users.findOne).toHaveBeenCalledWith({
        where: { email: 'amel@omnia.org' },
      });
    });
  });

  describe('jetons', () => {
    it("le jeton d'accès n'est pas vérifiable avec le secret de rafraîchissement, et inversement", async () => {
      users.findOne.mockResolvedValue(await makeUser());
      const { accessToken, refreshToken } = await service.login({
        email: 'amel@omnia.org',
        password: 'Correct-Horse-1',
      });

      await expect(
        jwt.verifyAsync(accessToken, { secret: REFRESH_SECRET }),
      ).rejects.toThrow();
      await expect(
        jwt.verifyAsync(refreshToken, { secret: ACCESS_SECRET }),
      ).rejects.toThrow();
    });
  });

  describe('refresh', () => {
    const issue = async () => {
      users.findOne.mockResolvedValue(await makeUser());
      return service.login({
        email: 'amel@omnia.org',
        password: 'Correct-Horse-1',
      });
    };

    it("émet de nouveaux jetons à partir d'un jeton de rafraîchissement valide", async () => {
      const { refreshToken } = await issue();
      users.findOne.mockResolvedValue(await makeUser());

      const tokens = await service.refresh(refreshToken);

      expect(
        await jwt.verifyAsync(tokens.accessToken, { secret: ACCESS_SECRET }),
      ).toMatchObject({ sub: 'user-1' });
      expect(
        await jwt.verifyAsync(tokens.refreshToken, { secret: REFRESH_SECRET }),
      ).toMatchObject({ sub: 'user-1' });
    });

    it('refuse un jeton quelconque (401)', async () => {
      await expect(service.refresh('not-a-jwt')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("refuse un jeton d'accès utilisé comme jeton de rafraîchissement (401)", async () => {
      const { accessToken } = await issue();

      await expect(service.refresh(accessToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('refuse un jeton signé avec un autre secret (401)', async () => {
      const forged = jwt.sign(
        { sub: 'user-1', role: UserRole.ADMIN, username: 'x' },
        { secret: 'attacker-secret' },
      );

      await expect(service.refresh(forged)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('refuse un jeton expiré (401)', async () => {
      const expired = jwt.sign(
        { sub: 'user-1', role: UserRole.EMPLOYEE, username: 'amel@omnia.org' },
        { secret: REFRESH_SECRET, expiresIn: -10 },
      );

      await expect(service.refresh(expired)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("refuse un jeton dont l'utilisateur n'existe plus (401)", async () => {
      const { refreshToken } = await issue();
      users.findOne.mockResolvedValue(null);

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('renvoie un message de confirmation', () => {
      expect(service.logout()).toEqual({ message: 'Logged out successfully' });
    });
  });
});
