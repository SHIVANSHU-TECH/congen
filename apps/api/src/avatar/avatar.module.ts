import { Module } from '@nestjs/common';
import { AvatarService } from './avatar.service.js';

/**
 * Avatar (HeyGen) generation module. Depends only on global modules
 * (Prisma, Storage, ProjectsCommon, Connections), so it can be imported by
 * AssetModule without introducing a circular dependency.
 */
@Module({
  providers: [AvatarService],
  exports: [AvatarService],
})
export class AvatarModule {}
