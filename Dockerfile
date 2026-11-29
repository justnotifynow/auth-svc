
# Stage 1: Install dependencies
FROM oven/bun:1 AS deps

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile


# Stage 2: Production runtime
FROM oven/bun:1 AS production

WORKDIR /app

ENV NODE_ENV=production

# Copy application dependencies
COPY --from=deps /app/node_modules ./node_modules

# Copy package metadata
COPY package.json bun.lock ./

# Copy application source
COPY src ./src

# Only if you plan to run `drizzle-kit migrate` inside the container:
COPY drizzle.config.ts ./

# Run as non-root user
USER bun

EXPOSE 4000

CMD ["bun", "run", "src/server.ts"]
