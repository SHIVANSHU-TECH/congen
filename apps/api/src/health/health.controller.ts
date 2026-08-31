import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueueService } from '../queue/queue.service.js';

/**
 * Liveness/readiness probe. Public (no JWT). Reports overall status plus each
 * dependency so a failing Postgres or Redis is visible without leaking detail.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  @Public()
  @Get()
  async check() {
    const [db, redis] = await Promise.all([
      this.prisma.isHealthy(),
      this.queue.isHealthy(),
    ]);
    return {
      status: db && redis ? 'ok' : 'degraded',
      checks: { db, redis },
    };
  }
}
