# ---- build the DinnerBits frontend ----
FROM node:20-alpine AS build

ARG SITE_URL=https://dinnerbits.nevatal.id
ENV SITE_URL=$SITE_URL

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- serve it with Nginx and proxy the game API ----
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
