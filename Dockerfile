FROM node:22-bookworm-slim AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/skill-core/package.json packages/skill-core/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3000 3001

CMD ["npm", "run", "start", "--workspace", "@skills-poc/api"]

