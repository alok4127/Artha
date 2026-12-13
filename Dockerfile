FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /data /audit && chown node:node /data /audit
COPY --chown=node:node server.mjs security.mjs write-auth.mjs audit.mjs audit-check.mjs ops-backup.mjs market.mjs stocks.mjs vault.mjs ./
COPY --chown=node:node dist/ ./dist/
USER node
ENV NODE_ENV=production PORT=5199 ARTHA_DATA=/data
EXPOSE 5199
CMD ["node","server.mjs"]
