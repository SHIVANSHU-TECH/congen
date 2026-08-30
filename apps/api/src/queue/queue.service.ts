import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis, { type Redis } from 'ioredis';
import { QUEUE, type RenderJobPayload } from '@congen/shared';
import { EnvService } from '../config/env.service.js';

/**
 * BullMQ producer for the `render` queue (name from @congen/shared QUEUE.render).
 * The api only *enqueues* jobs; the Python worker consumes them and reports
 * progress by updating the RenderJob row directly.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection!: Redis;
  private renderQueue!: Queue<RenderJobPayload>;

  constructor(private readonly env: EnvService) {}

  onModuleInit(): void {
    // maxRetriesPerRequest must be null for BullMQ's blocking connections.
    this.connection = new IORedis(this.env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
    this.renderQueue = new Queue<RenderJobPayload>(QUEUE.render, {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: { age: 3600, count: 100 },
        removeOnFail: false,
      },
    });
    this.logger.log(`Render queue "${QUEUE.render}" ready`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.renderQueue?.close();
    await this.connection?.quit();
  }

  /** Enqueue a render job. `jobId` is used as the BullMQ job id for idempotency. */
  async enqueueRender(payload: RenderJobPayload): Promise<void> {
    await this.renderQueue.add(QUEUE.render, payload, { jobId: payload.jobId });
    this.logger.log(`Enqueued render job ${payload.jobId}`);
  }

  /** Best-effort removal of a queued/waiting job on cancel. */
  async removeRender(jobId: string): Promise<void> {
    const job = await this.renderQueue.getJob(jobId);
    if (job) {
      try {
        await job.remove();
      } catch (err) {
        // Job may already be active/locked by the worker — that is fine.
        this.logger.warn(
          `Could not remove job ${jobId}: ${(err as Error).message}`,
        );
      }
    }
  }

  /** Redis liveness probe for /health. */
  async isHealthy(): Promise<boolean> {
    try {
      const pong = await this.connection.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
