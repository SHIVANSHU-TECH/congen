import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Project } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PROJECT_FULL_INCLUDE,
  ProjectSerializer,
  type FullProject,
} from './project.serializer.js';

/**
 * Shared project loading + ownership + serialization. Lives in a global module
 * so every feature controller can return a consistent, signed Project payload
 * without importing the ProjectsModule (avoids circular module deps).
 */
@Injectable()
export class ProjectAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serializer: ProjectSerializer,
  ) {}

  /** Throw if the project does not exist or is not owned by `userId`. */
  async assertOwned(projectId: string, userId: string): Promise<Project> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.userId !== userId) {
      throw new ForbiddenException('You do not own this project');
    }
    return project;
  }

  async full(projectId: string): Promise<FullProject> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: PROJECT_FULL_INCLUDE,
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  /** Reload + serialize the full project (signed URLs) after a mutation. */
  async serializedFull(projectId: string) {
    return this.serializer.toFull(await this.full(projectId));
  }

  async listSummaries(userId: string) {
    const projects = await this.prisma.project.findMany({
      where: { userId },
      include: PROJECT_FULL_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    return Promise.all(projects.map((p) => this.serializer.toSummary(p)));
  }
}
