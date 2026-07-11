FROM node:20-slim AS builder

WORKDIR /app

# Install Apifox CLI
RUN npm install -g apifox-cli

# Install dependencies
COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts

# Copy source and build
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ── Production stage ──────────────────────────────────────────
FROM node:20-slim

RUN npm install -g apifox-cli

# Create non-root user
RUN groupadd -r mcpuser && useradd -r -g mcpuser -m mcpuser

WORKDIR /app

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER mcpuser

EXPOSE 8000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/index.js", "--transport", "streamable-http"]
