package com.moco.dashboard.github;

import java.util.Map;

public interface GitHubClient {

    record Run(String status, String conclusion, String url) {
    }

    boolean exists(String path);

    /** 파일들을 한 커밋으로 브랜치에 올리고 커밋 SHA를 돌려준다. */
    String commit(String prefix, Map<String, byte[]> files, String message);

    /** 해당 커밋으로 시작된 빌드 워크플로 실행. 아직 없으면 null. */
    Run buildRun(String commitSha);
}
