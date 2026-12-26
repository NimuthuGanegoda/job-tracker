# Hugging Face Space wrapper.
#
# A Space repository holds only a Dockerfile and README.md, so this image clones
# the public repository at build time instead of copying sources. After pushing
# new commits to GitHub, use "Factory rebuild" in the Space settings to pick them
# up — a plain restart reuses the existing image.

FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN git clone --depth 1 https://github.com/NimuthuGanegoda/job-tracker.git /tmp/src \
    && mv /tmp/src/backend/package.json /tmp/src/backend/package-lock.json /app/ \
    && mv /tmp/src/backend/prisma /tmp/src/backend/prisma.config.ts /tmp/src/backend/src /app/ \
    && rm -rf /tmp/src

RUN npm ci --omit=dev

# prisma.config.ts resolves DATABASE_URL eagerly, but generate never connects.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate

USER node
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
