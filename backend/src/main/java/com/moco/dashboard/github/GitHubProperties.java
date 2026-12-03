package com.moco.dashboard.github;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 앱 소스를 커밋하고 빌드 결과를 읽는 GitHub 연결. 토큰은 이 레포의 contents 쓰기·actions 읽기만 가진 fine-grained 토큰. */
@ConfigurationProperties(prefix = "github")
public record GitHubProperties(String apiBase, String token, String repo, String branch, String buildWorkflow) {

    public boolean configured() {
        return token != null && !token.isBlank() && repo != null && !repo.isBlank();
    }
}
