# Targets: dev (next dev, source bind-mounted) and runtime (production build).
FROM node:26.15.0-alpine AS deps
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

FROM deps AS dev
COPY --chown=node:node . .
# Mount points for compose's anonymous volumes must exist (owned by node) in the image.
RUN mkdir -p .next
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0", "--port", "3000"]

FROM deps AS build
# Inlined into the client bundle at build time.
ARG NEXT_PUBLIC_IMG_BASE=/img
ENV NEXT_PUBLIC_IMG_BASE=$NEXT_PUBLIC_IMG_BASE
COPY --chown=node:node . .
RUN npm run build

FROM node:26.15.0-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
USER node
COPY --from=build --chown=node:node /app /app
EXPOSE 3000
CMD ["npm", "start", "--", "--hostname", "0.0.0.0", "--port", "3000"]
