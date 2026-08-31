import { Module } from '@nestjs/common';
import { AssetService } from './asset.service.js';
import { PexelsService } from './pexels.service.js';
import { PixabayService } from './pixabay.service.js';
import { AvatarModule } from '../avatar/avatar.module.js';

/**
 * Asset sourcing module: AI-optimized stock search (Pexels/Pixabay), scoring,
 * and persistence. Imports AvatarModule because approving assets kicks off
 * avatar generation. Relies on the global Ai/Prisma/ProjectsCommon modules for
 * AnthropicService, PrismaService, and ProjectAccess.
 */
@Module({
  imports: [AvatarModule],
  providers: [AssetService, PexelsService, PixabayService],
  exports: [AssetService],
})
export class AssetModule {}
