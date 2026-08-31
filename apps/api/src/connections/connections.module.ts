import { Global, Module } from '@nestjs/common';
import {
  CredentialStore,
  McpConnectionManager,
  resolveMasterKey,
} from '@congen/providers';
import { EnvService } from '../config/env.service.js';
import { ProviderConnectionService } from './provider-connection.service.js';
import { ConnectionsController } from './connections.controller.js';

/**
 * Connected-accounts module: per-user provider credentials + connection status.
 *
 * Provides the singleton CredentialStore (envelope encryption) and the MCP
 * connection manager, and exposes ProviderConnectionService so orchestration
 * code resolves per-user AI/Avatar providers instead of a shared env key.
 */
@Global()
@Module({
  controllers: [ConnectionsController],
  providers: [
    {
      provide: CredentialStore,
      useFactory: (env: EnvService) =>
        new CredentialStore(resolveMasterKey(env.credEncKey)),
      inject: [EnvService],
    },
    {
      provide: McpConnectionManager,
      useFactory: () => new McpConnectionManager(),
    },
    ProviderConnectionService,
  ],
  exports: [ProviderConnectionService],
})
export class ConnectionsModule {}
