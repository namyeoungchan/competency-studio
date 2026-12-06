package com.moco.dashboard.app.application;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import tools.jackson.databind.json.JsonMapper;

/**
 * 대시보드에서 먼저 막는 항목. 전체 규칙(Dockerfile 세부, 브라우저 파일 검사)은 CI의 scripts/container_check.py가 다시 본다.
 * 비밀값이 레포에 커밋되기 전에 여기서 막는 것이 목적이다.
 */
public final class AppChecks {

    public record Result(String appId, String version, String kind, List<String> errors) {
        public boolean passed() {
            return errors.isEmpty();
        }
    }

    private static final Pattern ID = Pattern.compile("[a-z][a-z0-9-]{1,39}");
    private static final Pattern VERSION = Pattern.compile("\\d+(\\.\\d+){0,2}");
    private static final List<Pattern> SECRETS = List.of(
            Pattern.compile("sk-ant-[A-Za-z0-9_-]{12,}"), Pattern.compile("rnd_[A-Za-z0-9]{20,}"),
            Pattern.compile("gh[pousr]_[A-Za-z0-9]{30,}"), Pattern.compile("github_pat_[A-Za-z0-9_]{30,}"),
            Pattern.compile("AKIA[0-9A-Z]{16}"), Pattern.compile("mgw_[A-Za-z0-9_-]{20,}"), Pattern.compile("-----BEGIN [A-Z ]*PRIVATE KEY-----"));
    private static final Pattern FORBIDDEN = Pattern.compile("(^|/)(\\.env(\\..*)?|\\.npmrc|\\.pypirc|id_rsa|id_ed25519|.*\\.(pem|key|p12|pfx))$");

    private AppChecks() {
    }

    @SuppressWarnings("unchecked")
    public static Result run(AppPackage pkg, JsonMapper json) {
        List<String> errors = new ArrayList<>();
        Map<String, byte[]> files = pkg.files();
        Map<String, Object> m = Map.of();
        byte[] raw = files.get("moco.json");
        if (raw == null) {
            errors.add("moco.json 없음 — 컨테이너 앱은 맨 위에 moco.json이 있어야 함");
        } else {
            try {
                m = json.readValue(raw, Map.class);
            } catch (RuntimeException e) {
                errors.add("moco.json을 읽을 수 없음");
            }
        }
        String id = String.valueOf(m.getOrDefault("id", ""));
        String version = String.valueOf(m.getOrDefault("version", ""));
        String kind = String.valueOf(m.getOrDefault("type", ""));
        if (!ID.matcher(id).matches()) errors.add("moco.json: id는 영소문자로 시작하는 영소문자·숫자·하이픈 2~40자");
        if (!VERSION.matcher(version).matches()) errors.add("moco.json: version은 1, 1.2, 1.2.3 형식");
        if (!"container".equals(kind)) errors.add("moco.json: type은 \"container\" (정적 앱 게시는 SDK 런타임 이후 지원)");
        String dockerfile = String.valueOf(m.getOrDefault("dockerfile", "Dockerfile"));
        if (!files.containsKey(dockerfile)) errors.add(dockerfile + " 없음");
        if (files.containsKey("package.json") && !files.containsKey("package-lock.json")) {
            errors.add("package.json에는 package-lock.json이 함께 있어야 함 (npm ci)");
        }
        for (var e : files.entrySet()) {
            if (FORBIDDEN.matcher(e.getKey()).find()) {
                errors.add(e.getKey() + ": 올릴 수 없는 파일 (비밀값·자격 증명)");
                continue;
            }
            if (e.getValue().length > 2_000_000) {
                continue;
            }
            String text = new String(e.getValue(), StandardCharsets.UTF_8);
            for (Pattern p : SECRETS) {
                if (p.matcher(text).find()) {
                    errors.add(e.getKey() + ": 비밀값 형태 문자열 포함 — 레포에 커밋하지 않음");
                    break;
                }
            }
        }
        return new Result(id, version, kind, errors);
    }
}
