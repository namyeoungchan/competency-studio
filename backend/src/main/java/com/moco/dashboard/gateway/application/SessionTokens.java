package com.moco.dashboard.gateway.application;

import com.moco.dashboard.render.Pem;
import com.moco.dashboard.render.RenderProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 참가자 세션 토큰: base64url(JSON 클레임) + "." + base64url(Ed25519 서명).
 * 컨테이너는 MOCO_SESSION_PUBLIC_KEY로 검증만 하고(container-skeleton server/index.mjs), 발급은 여기서만 한다.
 */
@Component
public class SessionTokens {

    public record Claims(String workshopId, String appId, String code, int day, long expiresAt) {
    }

    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    private final PrivateKey privateKey;
    private final PublicKey publicKey;
    private final JsonMapper json;

    public SessionTokens(GatewayProperties props, RenderProperties render, JsonMapper json) {
        this.json = json;
        try {
            KeyFactory kf = KeyFactory.getInstance("Ed25519");
            this.publicKey = kf.generatePublic(new X509EncodedKeySpec(der(Pem.publicKey(render.sessionPublicKey()))));
            String raw = props.sessionPrivateKey();
            this.privateKey = raw == null || raw.isBlank() ? null : kf.generatePrivate(new PKCS8EncodedKeySpec(der(raw)));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException("세션 서명 키 형식 오류 (MOCO_SESSION_PRIVATE_KEY·MOCO_SESSION_PUBLIC_KEY)", e);
        }
        if (privateKey != null && verify(sign(new Claims("probe", "probe", "probe", 1, Long.MAX_VALUE / 2))).isEmpty()) {
            throw new IllegalStateException("MOCO_SESSION_PRIVATE_KEY와 MOCO_SESSION_PUBLIC_KEY가 한 쌍이 아님");
        }
    }

    public boolean configured() {
        return privateKey != null;
    }

    public String sign(Claims c) {
        if (privateKey == null) {
            throw new GatewayException(503, "not_configured", "세션 서명 키가 설정되지 않음");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ws", c.workshopId());
        body.put("app", c.appId());
        body.put("code", c.code());
        body.put("day", c.day());
        body.put("exp", c.expiresAt());
        String encoded = B64.encodeToString(json.writeValueAsBytes(body));
        try {
            Signature s = Signature.getInstance("Ed25519");
            s.initSign(privateKey);
            s.update(encoded.getBytes(StandardCharsets.US_ASCII));
            return encoded + "." + B64.encodeToString(s.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("세션 서명 실패", e);
        }
    }

    /** 서명이 맞으면 클레임을 돌려준다. 만료 확인은 부르는 쪽에서 한다. */
    public Optional<Claims> verify(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{1,2000}\\.[A-Za-z0-9_-]{1,200}")) {
            return Optional.empty();
        }
        String[] parts = token.split("\\.");
        try {
            Signature s = Signature.getInstance("Ed25519");
            s.initVerify(publicKey);
            s.update(parts[0].getBytes(StandardCharsets.US_ASCII));
            if (!s.verify(Base64.getUrlDecoder().decode(parts[1]))) {
                return Optional.empty();
            }
            JsonNode n = json.readTree(Base64.getUrlDecoder().decode(parts[0]));
            return Optional.of(new Claims(n.path("ws").asString(), n.path("app").asString(), n.path("code").asString(),
                    n.path("day").asInt(), n.path("exp").asLong()));
        } catch (GeneralSecurityException | RuntimeException e) {
            return Optional.empty();
        }
    }

    private static byte[] der(String raw) {
        String body = raw.replaceAll("-----(BEGIN|END) [A-Z ]+-----", "").replace("\\n", "").replaceAll("\\s", "");
        return Base64.getDecoder().decode(body);
    }
}
