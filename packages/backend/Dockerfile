# better-sqlite3 is a native module, so the build stage needs a toolchain that
# the slim runtime image does not have to carry.
FROM node:22-bookworm-slim AS build

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/backend/package.json packages/backend/
COPY packages/dashboard/package.json packages/dashboard/

RUN npm ci --workspace=@job-intel/shared --workspace=@job-intel/backend --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/backend packages/backend

RUN npm run build --workspace=@job-intel/shared \
  && npm run build --workspace=@job-intel/backend


FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/backend/package.json ./packages/backend/package.json
COPY --from=build /app/packages/backend/dist ./packages/backend/dist
COPY --from=build /app/packages/backend/drizzle ./packages/backend/drizzle
COPY --from=build /app/packages/backend/node_modules ./packages/backend/node_modules

# The app resolves data/ and .env relative to the repo root, three levels up
# from packages/backend/dist — matching the local layout.
RUN mkdir -p /app/data/resumes /app/data/cover-letters

EXPOSE 4173

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4173)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "packages/backend/dist/index.js"]
