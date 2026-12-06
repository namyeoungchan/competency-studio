#!/usr/bin/env bash
# 운영 대시보드를 로컬에서 실제 Render·Postgres에 붙여 실행한다. 비밀값은 ~/.config/moco/*.env에서만 읽고 출력하지 않는다.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in render.env dashboard.env dashboard-db.env; do
  [[ -f ~/.config/moco/$f ]] || { echo "~/.config/moco/$f 없음" >&2; exit 1; }
  set -a; source ~/.config/moco/$f; set +a
done
export COOKIE_SECURE=false DASHBOARD_WEB_DIR="file:$PWD/frontend/dist/" PORT="${PORT:-8080}"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
[[ -f frontend/dist/index.html ]] || (cd frontend && npm run build)
(cd backend && ./gradlew --no-daemon -q bootJar)
exec "$JAVA_HOME/bin/java" -jar backend/build/libs/psi-workshop-dashboard-0.1.0.jar
