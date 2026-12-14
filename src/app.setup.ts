import { INestApplication, ValidationPipe } from '@nestjs/common';

// Configuration partagée entre main.ts et les tests e2e pour que les tests reflètent la prod
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
