FROM --platform=$BUILDPLATFORM golang:1.27.4-bookworm AS zlib-build
ARG TARGETARCH
ARG TARGETOS
ENV CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH}
RUN go install github.com/heartleo/zlib/cmd/zlib@v0.0.16 \
  && mkdir -p /out \
  && if [ -f "/go/bin/${GOOS}_${GOARCH}/zlib" ]; then cp "/go/bin/${GOOS}_${GOARCH}/zlib" /out/zlib; else cp /go/bin/zlib /out/zlib; fi

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production LUME_DATA_DIR=/data LUME_PORT=3000 HOME=/data/zlib-home
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY --from=zlib-build /out/zlib /usr/local/bin/zlib
COPY --from=zlib-build /go/pkg/mod/github.com/heartleo/zlib@v0.0.16/LICENSE /licenses/zlib-LICENSE
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates p7zip-full \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
