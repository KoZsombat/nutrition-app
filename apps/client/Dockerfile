FROM node:24-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Local development: Vite dev server
FROM base AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM base AS build
COPY . .
RUN npm run build

# Production: Caddy serves dist/ and proxies /api to the server
FROM caddy:2-alpine AS prod
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
