package com.moco.dashboard.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import com.moco.dashboard.gateway.application.JsonChecks;
import com.moco.dashboard.gateway.application.Masking;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class MaskingTest {

    @Test
    @DisplayName("유형별 탐지와 같은 값은 같은 번호")
    void detectsEachType() {
        Masking m = new Masking();
        String out = m.apply("연락처 010-1234-5678, 다시 01012345678, 사무실 02-345-6789, 메일 kim.ys@example.co.kr, "
                + "주민 900101-1234567, 카드 4111 1111 1111 1111, 계좌 110-123-456789, 면허 11-22-333333-44, 여권 M12345678");
        assertThat(out).contains("[전화번호_1]", "[전화번호_2]", "[이메일_1]", "[주민번호_1]", "[카드번호_1]", "[계좌번호_1]",
                "[신분증번호_1]", "[신분증번호_2]");
        assertThat(out).doesNotContain("5678", "kim.ys", "1234567", "4111", "456789", "333333", "M12345678");
        assertThat(out.split("\\[전화번호_1]", -1)).hasSize(3);
        assertThat(m.counts()).containsEntry("전화번호", 3).containsEntry("이메일", 1).containsEntry("카드번호", 1);
    }

    @Test
    @DisplayName("오탐하지 않을 것: 날짜·참가 코드·짧은 숫자·Luhn이 틀린 긴 숫자")
    void leavesOrdinaryTextAlone() {
        Masking m = new Masking();
        String text = "2026-12-05 회의, 참가 코드 AB2C-9XYZ, 3년 차 팀장 12명, 주문 1234567890123, 버전 1.2.3, 매출 1,234,567원";
        assertThat(m.apply(text)).isEqualTo(text);
        assertThat(m.counts()).isEmpty();
    }

    @Test
    @DisplayName("+82 국제 형식 전화번호")
    void internationalPhone() {
        assertThat(new Masking().apply("+82 10-9876-5432로 연락")).isEqualTo("[전화번호_1]로 연락");
    }

    @Test
    @DisplayName("AI JSON 응답: 코드 블록을 걷어 내고 스키마로 검증")
    void jsonChecks() {
        JsonMapper json = JsonMapper.builder().build();
        var schema = json.readTree("{\"type\":\"object\",\"required\":[\"items\"],\"properties\":{\"items\":{\"type\":\"array\","
                + "\"minItems\":2,\"items\":{\"type\":\"object\",\"required\":[\"text\"],\"properties\":{\"text\":{\"type\":\"string\",\"maxLength\":5}}}}}}");
        var ok = JsonChecks.parse("```json\n{\"items\":[{\"text\":\"하나\"},{\"text\":\"둘\"}]}\n```", json);
        assertThat(JsonChecks.errors(schema, ok)).isEmpty();
        var bad = JsonChecks.parse("{\"items\":[{\"text\":\"너무 긴 문장입니다\"}]}", json);
        assertThat(JsonChecks.errors(schema, bad)).hasSize(2);
        assertThat(JsonChecks.parse("JSON 없음", json)).isNull();
        assertThat(Map.of()).isEmpty();
    }
}
