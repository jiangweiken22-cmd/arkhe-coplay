FROM node:22-bookworm-slim

WORKDIR /app

# Install exact dependencies using prebuilt glibc binaries for better-sqlite3 on Debian Bookworm
COPY package.json package-lock.json ./
RUN npm ci

# Copy project source and build frontend + server production bundle
COPY . .
RUN npm run build && mkdir -p /app/data/storage /app/data/logs

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3300 \
    DATABASE_URL=/app/data/coplay.sqlite \
    STORAGE_DRIVER=LOCAL_FS \
    STORAGE_LOCAL_DIR=/app/data/storage \
    LOG_DIR=/app/data/logs

VOLUME ["/app/data"]
EXPOSE 3300

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3300) + '/api/auth/me').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["bash", "./scripts/dev-up.sh", "--prod"]
