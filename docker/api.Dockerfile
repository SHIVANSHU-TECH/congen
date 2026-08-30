# --- ConGen API (NestJS) -----------------------------------------------------
# Multi-stage: build the shared package + api, then run a slim runtime image.
FROM node:20-bookworm-slim AS build
WORKDIR /app

# Root manifests + workspace manifests (better layer caching).
COPY package.json package-lock.json* ./
COPY tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY prisma prisma

RUN npm install

# Sources
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npx prisma generate --schema prisma/schema.prisma \
  && npm run build --workspace @congen/shared \
  && npm run build --workspace @congen/api

# --- runtime ---
FROM node:20-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json

EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
