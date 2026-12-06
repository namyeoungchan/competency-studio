package com.moco.dashboard.gateway.application;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 게이트웨이 설정. 세션 서명 개인키와 Anthropic 키는 대시보드 환경 변수(secrets)로만 받는다.
 * prices는 모델별 USD/100만 토큰 단가(캐시 쓰기는 5분 캐시 기준), krwPerUsd는 원화 환산 환율이다.
 */
@ConfigurationProperties(prefix = "gateway")
public record GatewayProperties(
        String sessionPrivateKey,
        Duration sessionTtl,
        String anthropicApiKey,
        String model,
        String effort,
        int maxTokens,
        int maxConcurrent,
        int perMinute,
        BigDecimal krwPerUsd,
        Map<String, Price> prices) {

    public record Price(BigDecimal input, BigDecimal output, BigDecimal cacheRead, BigDecimal cacheWrite) {
    }

    /** 모르는 모델(서버 쪽 대체 모델 등)은 등록된 단가 중 가장 비싼 값으로 계산해 적게 잡히지 않게 한다. */
    public Price price(String modelId) {
        Price p = prices.get(modelId);
        if (p != null) {
            return p;
        }
        return prices.values().stream().reduce((a, b) -> a.output().compareTo(b.output()) >= 0 ? a : b)
                .orElseThrow(() -> new IllegalStateException("gateway.prices가 비어 있음"));
    }
}
