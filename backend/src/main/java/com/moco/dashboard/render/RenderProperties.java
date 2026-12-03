package com.moco.dashboard.render;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Render 연결 설정. API 키는 대시보드 서버의 환경 변수(secrets)로만 받는다.
 * appRepo·appRootDir는 첫 버전에서 워크숍 서버로 띄울 앱(레포의 Dockerfile 위치)이다.
 */
@ConfigurationProperties(prefix = "render")
public record RenderProperties(
        String apiBase,
        String apiKey,
        String ownerId,
        String region,
        String appRepo,
        String appBranch,
        String appRootDir,
        String gatewayUrl,
        String sessionPublicKey) {
}
