-- CreateEnum
CREATE TYPE "ProviderKind" AS ENUM ('claude', 'heygen');

-- CreateEnum
CREATE TYPE "AuthMode" AS ENUM ('api', 'managed', 'mcp', 'oauth', 'agent_sdk');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('not_connected', 'connecting', 'connected', 'expired', 'reauth_required', 'error', 'disconnected');

-- CreateTable
CREATE TABLE "provider_connections" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "ProviderKind" NOT NULL,
    "authMode" "AuthMode" NOT NULL,
    "status" "ConnectionStatus" NOT NULL DEFAULT 'not_connected',
    "encryptedCredential" TEXT,
    "providerAccountId" TEXT,
    "metadata" JSONB,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_connections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "provider_connections_userId_idx" ON "provider_connections"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "provider_connections_userId_provider_key" ON "provider_connections"("userId", "provider");

-- AddForeignKey
ALTER TABLE "provider_connections" ADD CONSTRAINT "provider_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
