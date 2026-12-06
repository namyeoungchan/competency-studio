package com.moco.dashboard.gateway.application;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 외부 AI 전송·저장 전 개인정보 마스킹 (docs/security/data-protection.md).
 * 한 요청(이 객체 하나) 안에서 같은 값은 같은 번호를 쓴다. 원래 값과 번호의 대응은 요청이 끝나면 버린다.
 * 이름·주소처럼 형식이 일정하지 않은 정보는 탐지를 보장하지 않는다.
 */
public final class Masking {

    private record Rule(String label, Pattern pattern, Predicate<String> valid) {
    }

    private static final List<Rule> RULES = List.of(
            new Rule("이메일", Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}"), v -> true),
            new Rule("주민번호", Pattern.compile("(?<!\\d)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01]) ?- ?[1-8]\\d{6}(?!\\d)"
                    + "|(?<!\\d)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])[1-8]\\d{6}(?!\\d)"), v -> true),
            new Rule("카드번호", Pattern.compile("(?<!\\d)\\d(?:[ -]?\\d){12,18}(?!\\d)"), Masking::luhn),
            new Rule("전화번호", Pattern.compile("(?<![\\d+])(?:\\+82[ -]?0?|0)(?:1[016789]|2|[3-6][1-5]|70)[ .-]?\\d{3,4}[ .-]?\\d{4}(?!\\d)"), v -> true),
            new Rule("신분증번호", Pattern.compile("(?<!\\d)\\d{2}-\\d{2}-\\d{6}-\\d{2}(?!\\d)"
                    + "|(?<![A-Za-z0-9])[MSRODG](?:\\d{8}|\\d{3}[A-Z]\\d{4})(?![A-Za-z0-9])"), v -> true),
            new Rule("계좌번호", Pattern.compile("(?<![\\d-])\\d{2,6}-\\d{2,6}-\\d{2,7}(?:-\\d{1,3})?(?![\\d-])"),
                    v -> { long n = v.chars().filter(Character::isDigit).count(); return n >= 10 && n <= 16; }));

    private final Map<String, Map<String, Integer>> numbers = new HashMap<>();
    private final Map<String, Integer> counts = new LinkedHashMap<>();

    public String apply(String text) {
        if (text == null || text.isEmpty()) {
            return text;
        }
        String out = text;
        for (Rule rule : RULES) {
            Matcher m = rule.pattern().matcher(out);
            StringBuilder sb = new StringBuilder();
            while (m.find()) {
                String value = m.group();
                if (!rule.valid().test(value)) {
                    m.appendReplacement(sb, Matcher.quoteReplacement(value));
                    continue;
                }
                Map<String, Integer> seen = numbers.computeIfAbsent(rule.label(), k -> new HashMap<>());
                int n = seen.computeIfAbsent(value.replaceAll("[^0-9A-Za-z@.]", ""), k -> seen.size() + 1);
                counts.merge(rule.label(), 1, Integer::sum);
                m.appendReplacement(sb, Matcher.quoteReplacement("[" + rule.label() + "_" + n + "]"));
            }
            m.appendTail(sb);
            out = sb.toString();
        }
        return out;
    }

    /** 유형별 탐지 건수. 예: {전화번호=2, 이메일=1} */
    public Map<String, Integer> counts() {
        return Map.copyOf(counts);
    }

    public String summary() {
        return counts.entrySet().stream().map(e -> e.getKey() + " " + e.getValue()).collect(Collectors.joining(", "));
    }

    static boolean luhn(String value) {
        String digits = value.replaceAll("\\D", "");
        if (digits.length() < 13 || digits.length() > 19) {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < digits.length(); i++) {
            int d = digits.charAt(digits.length() - 1 - i) - '0';
            if (i % 2 == 1) {
                d = d * 2 > 9 ? d * 2 - 9 : d * 2;
            }
            sum += d;
        }
        return sum % 10 == 0;
    }
}
