FROM node:20-alpine

RUN mkdir -p /app && chown node:node /app
WORKDIR /app

COPY --chown=node:node package*.json ./
RUN npm ci --production

COPY --chown=node:node . .

USER node

EXPOSE 3000

CMD ["node", "server.js"]
