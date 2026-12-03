# moco 컨테이너 앱 기본 틀. 베이스 이미지는 docs/apps/container-policy.json 허용 목록에서 digest로 고정한다.
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY server ./server
COPY public ./public
USER node
CMD ["node", "server/index.mjs"]
