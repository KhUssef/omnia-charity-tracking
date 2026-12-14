import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { AidDistributionModule } from './aid-distribution/aid-distribution.module';
import { AidModule } from './aid/aid.module';
import { LocationModule } from './location/location.module';
import { VisitModule } from './visit/visit.module';
import { UserModule } from './user/user.module';
import { FamilyModule } from './family/family.module';
import { ConfigModule } from './config/config.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user/entities/user.entity';
import { Aid } from './aid/entities/aid.entity';
import { AidDistribution } from './aid-distribution/entities/aid-distribution.entity';
import { Family } from './family/entities/family.entity';
import { FamilyNeed } from './family/entities/family-need.entity';
import { Visit } from './visit/entities/visit.entity';
import { VisitAidStat } from './dashboard/entities/visit-aid-stat.entity';
import { Location } from './location/entities/location.entity';
import { CityBoundary } from './location/entities/city-boundary.entity';
import { ScheduleModule } from '@nestjs/schedule';
import { DashboardModule } from './dashboard/dashboard.module';
import { Deposit } from './deposit/entities/deposit.entity';
import { DepositModule } from './deposit/deposit.module';
import { DepositStorageStat } from './dashboard/entities/deposit-storage-stat.entity';
import { AiRecommendationModule } from './ai-recommendation/ai-recommendation.module';
import { ChatbotModule } from './chatbot/chatbot.module';
import { ContactModule } from './contact/contact.module';
import { ContactMessage } from './contact/entities/contact-message.entity';
import { News } from './news/entities/news.entity';
import { Task } from './task/entities/task.entity';
import { AdminModule } from './admin/admin.module';
import { NewsModule } from './news/news.module';
import { TaskModule } from './task/task.module';
import { TraceabilityModule } from './traceability/traceability.module';
import { VulnerabilityModule } from './vulnerability/vulnerability.module';
import { VisitPlanModule } from './visit-plan/visit-plan.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';

// Lecture directe de process.env pour Railway (évite tout problème de ConfigModule)
const dbHost =
  process.env.DATABASE_HOST ||
  process.env.MYSQLHOST ||
  process.env.MYSQL_HOST ||
  'localhost';
const dbPort = parseInt(
  process.env.DATABASE_PORT ||
    process.env.MYSQLPORT ||
    process.env.MYSQL_PORT ||
    '3306',
  10,
);
const dbUser =
  process.env.DATABASE_USERNAME ||
  process.env.MYSQLUSER ||
  process.env.MYSQL_USER ||
  'root';
const dbPass =
  process.env.DATABASE_PASSWORD ||
  process.env.MYSQLPASSWORD ||
  process.env.MYSQL_PASSWORD;
const dbName =
  process.env.DATABASE_NAME ||
  process.env.MYSQLDATABASE ||
  process.env.MYSQL_DATABASE ||
  'omnia';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: dbHost,
      port: dbPort,
      username: dbUser,
      password: dbPass,
      database: dbName,
      entities: [
        User,
        Aid,
        AidDistribution,
        Family,
        FamilyNeed,
        Visit,
        Location,
        VisitAidStat,
        CityBoundary,
        Deposit,
        DepositStorageStat,
        ContactMessage,
        News,
        Task,
      ],
      synchronize: true,
    }),
    AuthModule,
    FamilyModule,
    UserModule,
    VisitModule,
    LocationModule,
    AidModule,
    AidDistributionModule,
    DashboardModule,
    DepositModule,
    AiRecommendationModule,
    ChatbotModule,
    ContactModule,
    AdminModule,
    NewsModule,
    TaskModule,
    TraceabilityModule,
    VulnerabilityModule,
    VisitPlanModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Fermé par défaut : toute route exige un JWT sauf @Public(), puis le rôle déclaré par @Roles()
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
