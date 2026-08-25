FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/backend/package.json packages/backend/
COPY packages/dashboard/package.json packages/dashboard/

RUN npm ci --workspace=@job-intel/shared --workspace=@job-intel/dashboard --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/dashboard packages/dashboard

# Default for the image; compose overrides at runtime via env_file + environment.
ENV API_URL=http://backend:4173

RUN npm run build --workspace=@job-intel/shared \
  && npm run build --workspace=@job-intel/dashboard


FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/dashboard ./packages/dashboard

WORKDIR /app/packages/dashboard

EXPOSE 3000

CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
