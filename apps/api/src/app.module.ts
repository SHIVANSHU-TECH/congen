import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorageModule } from './storage/storage.module.js';
import { QueueModule } from './queue/queue.module.js';
import { CreditModule } from './credits/credit.module.js';
import { ProjectsCommonModule } from './projects/projects-common.module.js';
import { AiModule } from './ai/ai.module.js';
import { ConnectionsModule } from './connections/connections.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ScriptModule } from './script/script.module.js';
import { AssetModule } from './assets/asset.module.js';
import { AvatarModule } from './avatar/avatar.module.js';
import { HealthController } from './health/health.controller.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

/**
 * Root module. Global modules (config, prisma, storage, queue, credits,
 * projects-common, ai, connections) are loaded first, then feature modules.
 * A global JWT guard protects every route except those marked `@Public()`,
 * and a global exception filter normalizes errors to the wire contract.
 */
@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    StorageModule,
    QueueModule,
    CreditModule,
    ProjectsCommonModule,
    AiModule,
    ConnectionsModule,
    AuthModule,
    ScriptModule,
    AssetModule,
    AvatarModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
