# Backend image for container hosts that build from the repository root
# (Fly.io, Koyeb, Docker Compose, a VPS). Render ignores it: render.yaml uses the
# native Node runtime instead. Hugging Face Spaces needs the wrapper in
# deploy/huggingface/ because a Space repository contains only Dockerfile + README.

FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --chown=node:node backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node backend/prisma ./prisma
COPY --chown=node:node backend/prisma.config.ts ./

# prisma.config.ts resolves DATABASE_URL eagerly, but generate never connects.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate

COPY --chown=node:node backend/src ./src

USER node

ENV PORT=7860
EXPOSE 7860

# Migrations need the real database, so they run at startup rather than at build.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
