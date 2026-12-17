# Build context = repo root:  docker build -f docker/Dockerfile .
FROM node:20-alpine AS build
WORKDIR /app
COPY src/package*.json ./
RUN npm install --omit=dev
COPY src/ ./

FROM node:20-alpine AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
