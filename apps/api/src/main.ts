import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { EnvService } from './config/env.service.js';

/**
 * API bootstrap. Validates DTOs globally, restricts CORS to the configured
 * origins, and enables shutdown hooks so the BullMQ/Redis connection closes
 * cleanly. The global JWT guard + exception filter are wired in AppModule.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const env = app.get(EnvService);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: env.corsOrigins, credentials: true });
  app.enableShutdownHooks();

  await app.listen(env.apiPort);
  Logger.log(`ConGen API listening on port ${env.apiPort}`, 'Bootstrap');
}

void bootstrap();
