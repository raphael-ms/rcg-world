# The Visconde game server (world room now, battle rooms from milestone 4).
# Build from the repo root:  docker build -f apps/server/Dockerfile .
FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@vb/server..."
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["pnpm", "--filter", "@vb/server", "start"]
