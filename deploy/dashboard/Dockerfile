# 운영 대시보드 이미지 (Render 빌드용, 빌드 컨텍스트는 레포 루트). 베이스 이미지는 digest로 고정한다.
FROM node:24.14.0-alpine@sha256:7fddd9ddeae8196abf4a3ef2de34e11f7b1a722119f91f28ddf1e99dcafdf114 AS web
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts
COPY frontend ./
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS api
WORKDIR /src/backend
COPY policy /src/policy
COPY .agents/skills/convert-workshop-app /src/.agents/skills/convert-workshop-app
COPY backend ./
RUN ./gradlew --no-daemon bootJar -x test -x checkstyleMain -x checkstyleTest

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=api /src/backend/build/libs/psi-workshop-dashboard-0.1.0.jar app.jar
COPY --from=web /src/frontend/dist /app/web
ENV DASHBOARD_WEB_DIR=file:/app/web/ JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
USER app
CMD ["java", "-jar", "/app/app.jar"]
