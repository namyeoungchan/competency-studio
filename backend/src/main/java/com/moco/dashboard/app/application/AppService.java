package com.moco.dashboard.app.application;

import com.moco.dashboard.app.domain.AppEvent;
import com.moco.dashboard.app.domain.AppStatus;
import com.moco.dashboard.app.domain.AppVersion;
import com.moco.dashboard.app.infrastructure.AppEventRepository;
import com.moco.dashboard.app.infrastructure.AppVersionRepository;
import com.moco.dashboard.github.GitHubClient;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.EnumSet;
import java.util.HexFormat;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * 컨테이너 앱 업로드. 대시보드 검사를 통과한 소스만 workshop-apps/<앱>/<버전>/으로 커밋하고,
 * 그 커밋이 시작한 app-build.yml(전체 검사·빌드·스캔) 결과를 따라간다. 버전은 한 번만 올릴 수 있다.
 */
@Service
public class AppService {

    public static final List<String> REVIEW_ITEMS = List.of(
            "게이트웨이 밖으로 보내는 요청이 없는지 코드에서 확인함",
            "서버 쪽 내장 자료의 출처·사용 승인을 확인함",
            "프롬프트가 브라우저로 내려가지 않는 것을 확인함");

    private final AppVersionRepository versions;
    private final AppEventRepository events;
    private final GitHubClient github;
    private final JsonMapper json;
    private final Clock clock;

    public AppService(AppVersionRepository versions, AppEventRepository events, GitHubClient github, JsonMapper json, Clock clock) {
        this.versions = versions;
        this.events = events;
        this.github = github;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AppVersion> list() {
        return versions.findAllByOrderByUploadedAtDescIdDesc();
    }

    @Transactional(readOnly = true)
    public AppVersion get(Long id) {
        return versions.findById(id).orElseThrow(() -> new NoSuchElementException("앱 버전 " + id + " 없음"));
    }

    @Transactional(readOnly = true)
    public List<AppEvent> events(Long id) {
        return events.findTop50ByAppVersionIdOrderByAtDescIdDesc(id);
    }

    @Transactional
    public AppVersion upload(byte[] zip, String actor) {
        AppPackage pkg = AppPackage.read(zip);
        AppChecks.Result r = AppChecks.run(pkg, json);
        String appId = r.appId().isBlank() ? "unknown" : r.appId();
        String version = r.version().isBlank() ? "0" : r.version();
        if (r.passed() && versions.existsByAppIdAndVersionAndStatusNot(appId, version, AppStatus.CHECK_FAILED)) {
            throw new InvalidStateException(appId + " v" + version + "은 이미 올라와 있음 — 버전은 바꾸지 않음, 새 버전 번호로 올림");
        }
        String report = r.passed() ? "대시보드 검사 통과 — 전체 검사·빌드·스캔은 app-build.yml" : String.join("\n", r.errors());
        AppVersion v = new AppVersion(appId, version, r.kind(), actor, clock.instant(), sha256(zip), pkg.totalBytes(),
                pkg.files().size(), report.length() > 4000 ? report.substring(0, 4000) : report, r.passed());
        if (!r.passed()) {
            v = versions.save(v);
            record(v, actor, "upload", "검사 실패 " + r.errors().size() + "건 — 레포에 커밋하지 않음");
            return v;
        }
        String path = "workshop-apps/" + appId + "/" + version;
        if (github.exists(path + "/moco.json")) {
            throw new InvalidStateException(path + "가 레포에 이미 있음 — 새 버전 번호로 올림");
        }
        String sha = github.commit(path, pkg.files(), "app: " + appId + " v" + version + " (uploaded by " + actor + ")");
        v.committed(path, sha);
        v = versions.save(v);
        record(v, actor, "upload", "검사 통과 · " + path + " 커밋 " + sha.substring(0, 7) + " → 빌드 대기");
        return v;
    }

    /** 스케줄러가 부른다. 커밋한 버전의 빌드 워크플로 결과를 반영한다. */
    @Transactional
    public void tick(Long id) {
        AppVersion v = get(id);
        GitHubClient.Run run = github.buildRun(v.getCommitSha());
        if (run == null) {
            return;
        }
        if (!"completed".equals(run.status())) {
            if (v.getStatus() == AppStatus.COMMITTED) {
                v.build(AppStatus.BUILDING, run.url());
                record(v, "빌드", "build", "빌드·스캔 시작");
            }
            return;
        }
        boolean ok = "success".equals(run.conclusion());
        v.build(ok ? AppStatus.BUILT : AppStatus.BUILD_FAILED, run.url());
        record(v, "빌드", "build", ok ? "검사·빌드·스캔 통과 — 운영자 리뷰 대기" : "빌드·스캔 실패 (" + run.conclusion() + ") — 실행 기록 확인");
    }

    @Transactional
    public AppVersion review(Long id, boolean approve, List<Boolean> checklist, String note, String actor) {
        AppVersion v = get(id);
        if (approve && (checklist == null || checklist.size() != REVIEW_ITEMS.size() || checklist.contains(false))) {
            throw new InvalidStateException("리뷰 항목을 모두 확인해야 승인할 수 있음");
        }
        if (!approve && (note == null || note.isBlank())) {
            throw new InvalidStateException("반려 사유가 필요함");
        }
        v.review(approve, actor, note, clock.instant());
        record(v, actor, approve ? "approve" : "reject", approve ? "승인 — 워크숍에 배포할 수 있음" : "반려: " + note);
        return v;
    }

    @Transactional(readOnly = true)
    public List<Long> pendingBuilds() {
        return versions.findByStatusIn(EnumSet.of(AppStatus.COMMITTED, AppStatus.BUILDING)).stream().map(AppVersion::getId).toList();
    }

    private void record(AppVersion v, String actor, String action, String result) {
        events.save(new AppEvent(v.getId(), clock.instant(), actor, action, result));
    }

    private static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
