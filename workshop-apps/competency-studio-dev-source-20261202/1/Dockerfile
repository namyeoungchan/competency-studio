# PSI 역량 스튜디오. 베이스 이미지는 docs/apps/container-policy.json 허용 목록에서 digest로 고정한다.
# 1단계에서 브라우저 라이브러리(xlsx·jszip·pdf.js·mammoth)를 lockfile 그대로 받고, 실행 이미지에서는 npm·corepack·yarn을 지운다.
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts && mkdir -p node_modules

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /app
ENV NODE_ENV=production
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY public ./public
USER node
CMD ["node", "server/index.mjs"]
