package com.moco.dashboard.gateway.application;

import com.moco.dashboard.gateway.domain.GatewayToken;
import com.moco.dashboard.gateway.infrastructure.GatewayTokenRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 워크숍 서버에 주는 게이트웨이 토큰. 배포할 때마다 새로 발급하고, 새 배포가 live가 되면 이전 토큰을 폐기한다.
 * 토큰이 새도 그 워크숍·앱 범위 밖에는 접근할 수 없다.
 */
@Service
public class GatewayTokens {

    public record Scope(String workshopId, String appId) {
    }

    private static final SecureRandom RANDOM = new SecureRandom();

    private final GatewayTokenRepository tokens;
    private final Clock clock;

    public GatewayTokens(GatewayTokenRepository tokens, Clock clock) {
        this.tokens = tokens;
        this.clock = clock;
    }

    @Transactional
    public String issue(String workshopId, String appId) {
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = "mgw_" + Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        tokens.save(new GatewayToken(workshopId, appId, sha256(token), clock.instant()));
        return token;
    }

    @Transactional(readOnly = true)
    public Optional<Scope> resolve(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer mgw_")) {
            return Optional.empty();
        }
        return tokens.findByTokenHashAndRevokedAtIsNull(sha256(authorization.substring("Bearer ".length()).strip()))
                .map(t -> new Scope(t.getWorkshopId(), t.getAppId()));
    }

    /** 이 워크숍의 토큰을 모두 폐기한다 (워크숍 삭제). */
    @Transactional
    public void revokeAll(String workshopId) {
        tokens.findByWorkshopIdAndRevokedAtIsNullOrderByIdDesc(workshopId).forEach(t -> t.revoke(clock.instant()));
    }

    /** 가장 최근 토큰만 남기고 폐기한다. 새 배포가 live가 된 뒤에 부른다. */
    @Transactional
    public int retireOlder(String workshopId) {
        List<GatewayToken> active = tokens.findByWorkshopIdAndRevokedAtIsNullOrderByIdDesc(workshopId);
        active.stream().skip(1).forEach(t -> t.revoke(clock.instant()));
        return Math.max(0, active.size() - 1);
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
