package com.moco.dashboard.gateway.application;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * AI 응답 JSON 처리: 코드 블록·앞뒤 설명을 걷어 내고 파싱한 뒤, 앱이 보낸 JSON Schema의 기본 키워드로 검증한다.
 * 지원: type, required, properties, additionalProperties(false), items, minItems, maxItems, minLength, maxLength, enum,
 * minimum, maximum.
 */
public final class JsonChecks {

    private JsonChecks() {
    }

    public static JsonNode parse(String text, JsonMapper json) {
        String t = text.strip();
        int start = indexOfAny(t, '{', '[');
        int end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
        if (start < 0 || end < start) {
            return null;
        }
        try {
            return json.readTree(t.substring(start, end + 1));
        } catch (RuntimeException e) {
            return null;
        }
    }

    public static List<String> errors(JsonNode schema, JsonNode value) {
        List<String> out = new ArrayList<>();
        check(schema, value, "$", out);
        return out;
    }

    private static void check(JsonNode s, JsonNode v, String at, List<String> out) {
        if (s == null || !s.isObject() || out.size() > 20) {
            return;
        }
        String type = s.path("type").asString("");
        if (!type.isEmpty() && !typeMatches(type, v)) {
            out.add(at + ": " + type + " 아님");
            return;
        }
        if (s.has("enum")) {
            boolean found = false;
            for (JsonNode e : s.get("enum")) {
                found |= e.equals(v);
            }
            if (!found) {
                out.add(at + ": 허용되지 않은 값");
            }
        }
        if (v.isString()) {
            int len = v.asString().codePointCount(0, v.asString().length());
            if (s.has("minLength") && len < s.get("minLength").asInt()) {
                out.add(at + ": 너무 짧음");
            }
            if (s.has("maxLength") && len > s.get("maxLength").asInt()) {
                out.add(at + ": 너무 김");
            }
        }
        if (v.isNumber()) {
            if (s.has("minimum") && v.asDouble() < s.get("minimum").asDouble()) {
                out.add(at + ": 최솟값 미만");
            }
            if (s.has("maximum") && v.asDouble() > s.get("maximum").asDouble()) {
                out.add(at + ": 최댓값 초과");
            }
        }
        if (v.isArray()) {
            if (s.has("minItems") && v.size() < s.get("minItems").asInt()) {
                out.add(at + ": 항목 " + v.size() + "개 (최소 " + s.get("minItems").asInt() + ")");
            }
            if (s.has("maxItems") && v.size() > s.get("maxItems").asInt()) {
                out.add(at + ": 항목 " + v.size() + "개 (최대 " + s.get("maxItems").asInt() + ")");
            }
            int i = 0;
            for (JsonNode item : v) {
                check(s.get("items"), item, at + "[" + i++ + "]", out);
            }
        }
        if (v.isObject()) {
            for (JsonNode r : s.path("required")) {
                if (!v.has(r.asString())) {
                    out.add(at + "." + r.asString() + ": 없음");
                }
            }
            JsonNode props = s.path("properties");
            for (Map.Entry<String, JsonNode> e : v.properties()) {
                if (props.has(e.getKey())) {
                    check(props.get(e.getKey()), e.getValue(), at + "." + e.getKey(), out);
                } else if (s.path("additionalProperties").isBoolean() && !s.path("additionalProperties").asBoolean()) {
                    out.add(at + "." + e.getKey() + ": 허용되지 않은 필드");
                }
            }
        }
    }

    private static boolean typeMatches(String type, JsonNode v) {
        return switch (type) {
            case "object" -> v.isObject();
            case "array" -> v.isArray();
            case "string" -> v.isString();
            case "integer" -> v.isIntegralNumber();
            case "number" -> v.isNumber();
            case "boolean" -> v.isBoolean();
            case "null" -> v.isNull();
            default -> true;
        };
    }

    private static int indexOfAny(String s, char a, char b) {
        int i = s.indexOf(a);
        int j = s.indexOf(b);
        return i < 0 ? j : j < 0 ? i : Math.min(i, j);
    }
}
