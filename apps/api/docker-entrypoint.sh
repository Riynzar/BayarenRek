#!/bin/sh
set -e

echo "[bayarenrek-api] Applying Prisma production migrations..."
npx prisma migrate deploy

echo "[bayarenrek-api] Starting NestJS server..."
exec node dist/src/main.js
