# ==============================================================================
# Stage 1: Install dependencies, generate Prisma client, and compile NestJS API
# ==============================================================================
FROM node:20-slim AS builder

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@12.15.0

WORKDIR /workspace

# Copy monorepo lockfile and API manifest first for Docker layer caching
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json

RUN pnpm install --filter bayarenrek-api... --frozen-lockfile

# Copy API source and Prisma schema
COPY apps/api apps/api

WORKDIR /workspace/apps/api
RUN pnpm exec prisma generate && pnpm run build

# ==============================================================================
# Stage 2: Minimal non-root production runtime (UID 1000 `node` matches Ubuntu host)
# ==============================================================================
FROM node:20-slim AS runner

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# Preserve /workspace/apps/api depth so pnpm workspace symlinks stay valid
WORKDIR /workspace/apps/api

COPY --from=builder /workspace/node_modules /workspace/node_modules
COPY --from=builder /workspace/apps/api/node_modules /workspace/apps/api/node_modules
COPY --from=builder /workspace/apps/api/package.json /workspace/apps/api/package.json
COPY --from=builder /workspace/apps/api/prisma /workspace/apps/api/prisma
COPY --from=builder /workspace/apps/api/dist /workspace/apps/api/dist
COPY apps/api/docker-entrypoint.sh /workspace/apps/api/docker-entrypoint.sh

# Normalize CRLF (when built from Windows), mark executable, and prepare upload dirs owned by non-root user `node` (1000:1000)
RUN sed -i 's/\r$//' /workspace/apps/api/docker-entrypoint.sh \
  && chmod +x /workspace/apps/api/docker-entrypoint.sh \
  && mkdir -p /app/uploads/receipts /app/uploads/proofs /app/uploads/avatars \
  && chown -R node:node /workspace /app/uploads

ENV NODE_ENV=production
ENV PORT=4000
ENV UPLOAD_DIR=/app/uploads

USER node

EXPOSE 4000

ENTRYPOINT ["/workspace/apps/api/docker-entrypoint.sh"]
