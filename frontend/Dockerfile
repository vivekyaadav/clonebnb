# Dev image: deps baked in, source bind-mounted by compose for hot reload.
FROM node:26.15.0-alpine
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY --chown=node:node . .
# Mount points for compose's anonymous volumes must exist (owned by node) in the image.
RUN mkdir -p .next
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0", "--port", "3000"]
