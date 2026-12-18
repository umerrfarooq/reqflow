# Build context = repo root:  docker build -f docker/Dockerfile .
FROM node:20.19-alpine AS build
WORKDIR /app
COPY src/package*.json ./
RUN npm ci --omit=dev
COPY src/ ./

FROM node:20.19-alpine AS runtime
LABEL org.opencontainers.image.title="ReqFlow" \
      org.opencontainers.image.description="Requirements & IEEE-830 SRS Platform" \
      org.opencontainers.image.source="https://github.com/umerrfarooq/reqflow"
ENV NODE_ENV=production PORT=3000
# Runtime ko npm/yarn/corepack ki zaroorat nahi: attack surface kam, scan clean
RUN apk upgrade --no-cache && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
