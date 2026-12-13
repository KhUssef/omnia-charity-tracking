import { Injectable } from '@nestjs/common';
import { ConfigService as NestConfigService } from '@nestjs/config';
import { Config, DatabaseConfig, GoogleMapsConfig } from './config.interface';

@Injectable()
export class ConfigService {
  constructor(private configService: NestConfigService) {
    this.assertRequiredEnv();
  }

  // L'application refuse de démarrer si un secret obligatoire est absent (aucune valeur par défaut)
  private assertRequiredEnv() {
    const missing: string[] = [];
    if (!this.configService.get<string>('JWT_SECRET'))
      missing.push('JWT_SECRET');
    if (!this.configService.get<string>('JWT_REFRESH_SECRET'))
      missing.push('JWT_REFRESH_SECRET');
    if (
      !this.configService.get<string>('DATABASE_PASSWORD') &&
      !this.configService.get<string>('MYSQLPASSWORD') &&
      !this.configService.get<string>('MYSQL_PASSWORD')
    ) {
      missing.push('DATABASE_PASSWORD');
    }
    if (missing.length > 0) {
      throw new Error(
        `Variables d'environnement obligatoires manquantes : ${missing.join(', ')}. Voir .env.example.`,
      );
    }
  }

  get<T>(key: string): T {
    const val = this.configService.get<string>(key);
    if (!val) {
      throw new Error(`Key ${key} not found in the configuration`);
    }
    return val as T;
  }

  getDatabaseConfig(): DatabaseConfig {
    // Supporte les variables custom (DATABASE_*) et celles de Railway/MySQL (MYSQL*)
    return {
      host:
        this.configService.get<string>('DATABASE_HOST') ||
        this.configService.get<string>('MYSQLHOST') ||
        this.configService.get<string>('MYSQL_HOST') ||
        'localhost',
      port:
        this.configService.get<number>('DATABASE_PORT') ||
        this.configService.get<number>('MYSQLPORT') ||
        this.configService.get<number>('MYSQL_PORT') ||
        3306,
      username:
        this.configService.get<string>('DATABASE_USERNAME') ||
        this.configService.get<string>('MYSQLUSER') ||
        this.configService.get<string>('MYSQL_USER') ||
        'newuser',
      password:
        this.configService.get<string>('DATABASE_PASSWORD') ||
        this.configService.get<string>('MYSQLPASSWORD') ||
        this.configService.get<string>('MYSQL_PASSWORD') ||
        '',
      database:
        this.configService.get<string>('DATABASE_NAME') ||
        this.configService.get<string>('MYSQLDATABASE') ||
        this.configService.get<string>('MYSQL_DATABASE') ||
        'omnia',
    };
  }

  getJwtConfig() {
    return {
      jwtSecret: this.configService.getOrThrow<string>('JWT_SECRET'),
      jwtExpiration: this.configService.get<string>('JWT_EXPIRATION') || '1h',
      jwtRefreshSecret:
        this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      jwtRefreshExpiration:
        this.configService.get<string>('JWT_REFRESH_EXPIRATION') || '7d',
    };
  }

  getGoogleMapsConfig(): GoogleMapsConfig {
    return {
      geocodeBaseUrl:
        this.configService.get<string>('GOOGLE_MAPS_GEOCODE_URL') ||
        'https://nominatim.openstreetmap.org/reverse',
    };
  }
}
