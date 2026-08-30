import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ScriptService } from './script.service.js';
import { UpdateScriptDto } from './dto/script.dto.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ProjectAccess } from '../projects/project-access.service.js';

@Controller('projects/:id')
export class ScriptController {
  constructor(
    private readonly script: ScriptService,
    private readonly access: ProjectAccess,
  ) {}

  @Post('script/generate')
  @HttpCode(HttpStatus.ACCEPTED)
  async generate(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
  ) {
    await this.access.assertOwned(id, userId);
    // Async: kicks off generation; the client polls GET /projects/:id.
    this.script.generateInBackground(id, userId);
    return { project: await this.access.serializedFull(id) };
  }

  @Patch('script')
  @HttpCode(HttpStatus.OK)
  async edit(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: UpdateScriptDto,
  ) {
    return { project: await this.script.editScript(id, userId, dto) };
  }

  @Patch('scenes/:sceneId')
  @HttpCode(HttpStatus.OK)
  async editScene(
    @Param('id') id: string,
    @Param('sceneId') sceneId: string,
    @CurrentUser('userId') userId: string,
    @Body() body: unknown,
  ) {
    const scene = await this.script.editScene(
      id,
      userId,
      Number(sceneId),
      body,
    );
    return { scene };
  }

  @Post('script/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return { project: await this.script.approve(id, userId) };
  }
}
