import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  BadRequestException,
} from '@nestjs/common';
import type { ProviderKind } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { EnvService } from '../config/env.service.js';
import { ProviderConnectionService } from './provider-connection.service.js';
import { ConnectClaudeDto } from './dto/connections.dto.js';

const VALID_PROVIDERS: ProviderKind[] = ['claude', 'heygen'];

@Controller('connections')
export class ConnectionsController {
  constructor(
    private readonly connections: ProviderConnectionService,
    private readonly env: EnvService,
  ) {}

  /** Status of every provider connection for the current user. */
  @Get()
  async list(@CurrentUser('userId') userId: string) {
    return { connections: await this.connections.listConnections(userId) };
  }

  /** Connect Claude by storing the user's OWN Anthropic API key (encrypted). */
  @Post('claude')
  @HttpCode(HttpStatus.OK)
  async connectClaude(
    @CurrentUser('userId') userId: string,
    @Body() dto: ConnectClaudeDto,
  ) {
    return { connection: await this.connections.connectClaude(userId, dto.apiKey) };
  }

  /**
   * Begin the HeyGen Remote MCP OAuth flow. Until our domain is whitelisted and
   * OAuth is configured, this reports availability:false with actionable copy —
   * we never fake a connection or silently fall back to an API key.
   */
  @Post('heygen/start')
  @HttpCode(HttpStatus.OK)
  async startHeygen(@CurrentUser('userId') _userId: string) {
    if (!this.env.heygenOAuthConfigured) {
      return {
        available: false,
        reason: 'pending_whitelisting',
        message:
          'HeyGen connection is not available yet. It requires our domain to be ' +
          'whitelisted for HeyGen Remote MCP; we will enable it as soon as that lands.',
      };
    }
    // Full authorization-URL issuance lands with the whitelisted OAuth client.
    return {
      available: true,
      message: 'HeyGen OAuth is configured; authorization flow wiring is in progress.',
    };
  }

  /** Disconnect a provider and wipe its stored secret. */
  @Delete(':provider')
  @HttpCode(HttpStatus.OK)
  async disconnect(
    @CurrentUser('userId') userId: string,
    @Param('provider') provider: string,
  ) {
    if (!VALID_PROVIDERS.includes(provider as ProviderKind)) {
      throw new BadRequestException(`Unknown provider "${provider}".`);
    }
    await this.connections.disconnect(userId, provider as ProviderKind);
    return { ok: true };
  }
}
