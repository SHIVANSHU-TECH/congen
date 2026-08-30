import { Global, Module } from '@nestjs/common';
import { ProjectSerializer } from './project.serializer.js';
import { ProjectAccess } from './project-access.service.js';

/**
 * Global project primitives (loading, ownership, serialization) shared by every
 * feature module. Depends only on the global Prisma + Storage modules, so it
 * introduces no circular dependencies.
 */
@Global()
@Module({
  providers: [ProjectSerializer, ProjectAccess],
  exports: [ProjectSerializer, ProjectAccess],
})
export class ProjectsCommonModule {}
