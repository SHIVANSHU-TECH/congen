import { Module } from '@nestjs/common';
import { ScriptController } from './script.controller.js';
import { ScriptService } from './script.service.js';
import { AssetModule } from '../assets/asset.module.js';

@Module({
  imports: [AssetModule],
  controllers: [ScriptController],
  providers: [ScriptService],
  exports: [ScriptService],
})
export class ScriptModule {}
