FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/app/data
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node *.mjs ./
COPY --chown=node:node public ./public
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
