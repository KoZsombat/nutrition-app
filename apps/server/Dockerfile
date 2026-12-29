FROM node:24-alpine AS base
WORKDIR /app
RUN apk add --no-cache yt-dlp ffmpeg
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 3000

# Local development: watch-free tsx run
FROM base AS dev
CMD ["npm", "run", "dev"]

# Production: apply pending migrations, then start
FROM base AS prod
ENV NODE_ENV=production
CMD ["sh", "-c", "npm run db:migrate && exec node --import tsx src/server.ts"]
