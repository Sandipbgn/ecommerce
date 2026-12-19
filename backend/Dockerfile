FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build
RUN npx tsc --ignoreConfig prisma/seed.ts --outDir dist-seed --target ES2022 --module commonjs --types node --esModuleInterop --skipLibCheck

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-seed ./dist-seed
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/storage ./storage
# baked-in seed images; copied into the (persistent) storage volume on start without overwriting uploads
COPY --from=builder /app/storage ./storage-baked

RUN mkdir -p storage/uploads

EXPOSE 3030

CMD ["sh", "-c", "npx prisma migrate deploy && if [ \"$RUN_SEED\" = \"true\" ]; then node dist-seed/seed.js; fi && node dist/server.js"]
