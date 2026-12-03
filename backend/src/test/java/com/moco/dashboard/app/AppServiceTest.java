package com.moco.dashboard.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.app.application.AppService;
import com.moco.dashboard.app.domain.AppStatus;
import com.moco.dashboard.app.domain.AppVersion;
import com.moco.dashboard.github.GitHubClient;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopService;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AppServiceTest {

    @Autowired AppService apps;
    @Autowired WorkshopService workshops;
    @Autowired TestSupport.FakeGitHub github;
    @Autowired TestSupport.FakeRender render;

    private static final List<Boolean> ALL = List.of(true, true, true);

    static byte[] zip(Map<String, String> files) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(buf)) {
            for (var f : files.entrySet()) {
                z.putNextEntry(new ZipEntry(f.getKey()));
                z.write(f.getValue().getBytes(StandardCharsets.UTF_8));
                z.closeEntry();
            }
        }
        return buf.toByteArray();
    }

    static byte[] app(String version) throws IOException {
        return zip(Map.of(
                "studio/moco.json", "{\"id\":\"competency-studio\",\"version\":\"" + version + "\",\"type\":\"container\"}",
                "studio/Dockerfile", "FROM node:22-alpine@sha256:" + "a".repeat(64) + "\nUSER node\nCMD [\"node\",\"server/index.mjs\"]\n",
                "studio/server/index.mjs", "// app",
                "studio/package.json", "{}",
                "studio/package-lock.json", "{}"));
    }

    @Test
    @DisplayName("업로드 → 커밋 → 빌드 통과 → 승인 → 워크숍에 배포")
    void uploadBuildApproveDeploy() throws IOException {
        AppVersion v = apps.upload(app("24"), "ops");
        assertThat(v.getStatus()).isEqualTo(AppStatus.COMMITTED);
        assertThat(github.commits).containsExactly(
                "workshop-apps/competency-studio/24 [Dockerfile, moco.json, package-lock.json, package.json, server/index.mjs]");
        github.run = new GitHubClient.Run("in_progress", null, "https://github.com/run/1");
        apps.tick(v.getId());
        assertThat(apps.get(v.getId()).getStatus()).isEqualTo(AppStatus.BUILDING);
        github.run = new GitHubClient.Run("completed", "success", "https://github.com/run/1");
        apps.tick(v.getId());
        assertThat(apps.get(v.getId()).getStatus()).isEqualTo(AppStatus.BUILT);
        assertThatThrownBy(() -> apps.review(v.getId(), true, List.of(true, false, true), null, "ops")).isInstanceOf(InvalidStateException.class);
        apps.review(v.getId(), true, ALL, null, "ops");
        assertThat(apps.get(v.getId()).getStatus()).isEqualTo(AppStatus.APPROVED);

        workshops.create(new CreateWorkshop("ws-app", "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        workshops.assignApp("ws-app", v.getId(), "ops");
        workshops.provision("ws-app", "ops", null);
        assertThat(render.calls).containsExactly("create ws-app free ws-app workshop-apps/competency-studio/24");
        assertThat(workshops.get("ws-app").getStatus()).isEqualTo(WorkshopStatus.PROVISIONING);
    }

    @Test
    @DisplayName("빌드 실패한 버전은 승인할 수 없음")
    void buildFailureBlocksApproval() throws IOException {
        AppVersion v = apps.upload(app("2"), "ops");
        github.run = new GitHubClient.Run("completed", "failure", "https://github.com/run/2");
        apps.tick(v.getId());
        assertThat(apps.get(v.getId()).getStatus()).isEqualTo(AppStatus.BUILD_FAILED);
        assertThatThrownBy(() -> apps.review(v.getId(), true, ALL, null, "ops")).isInstanceOf(InvalidStateException.class);
    }

    @Test
    @DisplayName("같은 버전은 다시 올릴 수 없음")
    void versionIsImmutable() throws IOException {
        apps.upload(app("3"), "ops");
        assertThatThrownBy(() -> apps.upload(app("3"), "ops")).isInstanceOf(InvalidStateException.class);
    }

    @Test
    @DisplayName("비밀값·금지 파일이 있으면 커밋하지 않음")
    void secretsAreNeverCommitted() throws IOException {
        byte[] bad = zip(Map.of("moco.json", "{\"id\":\"x-app\",\"version\":\"1\",\"type\":\"container\"}", "Dockerfile", "FROM x",
                ".env", "ANTHROPIC_API_KEY=x", "server/ai.js", "const k = 'sk-ant-api03-AAAAAAAAAAAAAAAAAAAA';"));
        AppVersion v = apps.upload(bad, "ops");
        assertThat(v.getStatus()).isEqualTo(AppStatus.CHECK_FAILED);
        assertThat(v.getCheckReport()).contains(".env").contains("server/ai.js");
        assertThat(github.commits).isEmpty();
    }

    @Test
    @DisplayName("압축 밖을 가리키는 경로는 거부")
    void zipSlipIsRejected() throws IOException {
        assertThatThrownBy(() -> apps.upload(zip(Map.of("../../etc/passwd", "x", "moco.json", "{}")), "ops"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("안전하지 않음");
    }

    @Test
    @DisplayName("승인 안 된 버전은 워크숍에 붙일 수 없음")
    void onlyApprovedVersionsDeploy() throws IOException {
        AppVersion v = apps.upload(app("5"), "ops");
        workshops.create(new CreateWorkshop("ws-x", "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        assertThatThrownBy(() -> workshops.assignApp("ws-x", v.getId(), "ops")).isInstanceOf(InvalidStateException.class);
    }
}
