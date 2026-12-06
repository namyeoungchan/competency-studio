package com.moco.dashboard.workshop.application;

import com.moco.dashboard.app.domain.AppStatus;
import com.moco.dashboard.app.domain.AppVersion;
import com.moco.dashboard.app.infrastructure.AppVersionRepository;
import com.moco.dashboard.gateway.application.GatewayTokens;
import com.moco.dashboard.render.Pem;
import com.moco.dashboard.render.RenderClient;
import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.render.RenderProperties;
import com.moco.dashboard.render.RenderService;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.Workshop;
import com.moco.dashboard.workshop.domain.WorkshopEvent;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import com.moco.dashboard.workshop.infrastructure.WorkshopEventRepository;
import com.moco.dashboard.workshop.infrastructure.WorkshopRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 워크숍 상태 전환. 모든 전환과 실패를 workshop_events에 남기고, 같은 Idempotency-Key 요청은 한 번만 처리한다.
 * Render 호출이 실패하면 상태를 바꾸지 않고 실패 기록만 남긴다.
 */
@Service
public class WorkshopService {

    private static final Set<String> PLANS = Set.of("free", "starter", "standard", "pro");
    private static final String SYSTEM = "자동 일정";

    private final WorkshopRepository workshops;
    private final WorkshopEventRepository events;
    private final AppVersionRepository apps;
    private final RenderClient render;
    private final GatewayTokens gatewayTokens;
    private final WorkshopDomains domains;
    private final RenderProperties renderProps;
    private final WorkshopProperties props;
    private final Clock clock;

    public WorkshopService(WorkshopRepository workshops, WorkshopEventRepository events, AppVersionRepository apps, RenderClient render,
                           GatewayTokens gatewayTokens, WorkshopDomains domains, RenderProperties renderProps, WorkshopProperties props, Clock clock) {
        this.workshops = workshops;
        this.events = events;
        this.apps = apps;
        this.render = render;
        this.gatewayTokens = gatewayTokens;
        this.domains = domains;
        this.renderProps = renderProps;
        this.props = props;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<Workshop> list() {
        return workshops.findAllByOrderByStartAtDesc();
    }

    @Transactional(readOnly = true)
    public Workshop get(String id) {
        return workshops.findById(id).orElseThrow(() -> new NoSuchElementException("워크숍 " + id + " 없음"));
    }

    @Transactional(readOnly = true)
    public List<WorkshopEvent> events(String id) {
        return events.findTop50ByWorkshopIdOrderByAtDescIdDesc(id);
    }

    @Transactional(readOnly = true)
    public List<WorkshopEvent> audit() {
        return events.findTop100ByOrderByAtDescIdDesc();
    }

    @Transactional
    public Workshop create(CreateWorkshop c, String actor) {
        if (workshops.existsById(c.id())) {
            throw new InvalidStateException("이미 있는 워크숍 ID " + c.id());
        }
        requirePlan(c.plan());
        Instant now = clock.instant();
        Workshop w = workshops.save(new Workshop(c.id(), c.customer(), c.title(), c.startAt(), c.endAt(),
                c.participantsPlanned(), c.budgetKrw(), c.plan(), c.autoSchedule(), now));
        record(w, actor, "create", null, WorkshopStatus.DRAFT, null, null, "등록");
        return w;
    }

    @Transactional
    public Workshop update(String id, UpdateWorkshop u, String actor) {
        Workshop w = get(id);
        Instant now = clock.instant();
        boolean live = w.getStatus() == WorkshopStatus.OPEN || w.getStatus() == WorkshopStatus.STARTING;
        if (live && (u.customer() != null || u.title() != null || u.startAt() != null || u.participantsPlanned() != null || u.plan() != null)) {
            throw new InvalidStateException("진행 중에는 종료 시각·예산·자동 일정만 바꿀 수 있음");
        }
        if (u.plan() != null) {
            requirePlan(u.plan());
        }
        w.reschedule(or(u.customer(), w.getCustomer()), or(u.title(), w.getTitle()), or(u.startAt(), w.getStartAt()),
                or(u.endAt(), w.getEndAt()), or(u.participantsPlanned(), w.getParticipantsPlanned()),
                or(u.budgetKrw(), w.getBudgetKrw()), or(u.plan(), w.getPlan()), now);
        if (u.autoSchedule() != null) {
            w.setAutoSchedule(u.autoSchedule(), now);
        }
        record(w, actor, "update", null, null, null, null, "정보 수정");
        return w;
    }

    /**
     * draft → provisioning: Render 서비스를 만든다. 첫 배포가 끝나면 스케줄러가 끄고 ready로 바꾼다.
     * 이전 첫 배포가 실패해 서비스가 이미 있으면 새로 만들지 않고 환경 변수를 고쳐 다시 배포한다.
     */
    @Transactional(noRollbackFor = {RenderException.class, com.moco.dashboard.dns.DnsException.class})
    public Workshop provision(String id, String actor, String key) {
        Workshop w = get(id);
        if (seen(key)) {
            return w;
        }
        require(w, WorkshopStatus.PROVISIONING);
        AppVersion app = w.getAppVersionId() == null ? null : apps.findById(w.getAppVersionId()).orElse(null);
        String rootDir = app == null ? renderProps.appRootDir() : app.getRepoPath();
        Map<String, String> env = new LinkedHashMap<>();
        env.put("WORKSHOP_ID", w.getId());
        String appId = app == null ? "container-skeleton" : app.getAppId();
        env.put("APP_ID", appId);
        env.put("MOCO_GATEWAY_URL", renderProps.gatewayUrl());
        // 배포마다 새 토큰. 이전 토큰은 새 배포가 live가 될 때 폐기한다(tick).
        env.put("MOCO_GATEWAY_TOKEN", gatewayTokens.issue(w.getId(), appId));
        env.put("MOCO_SESSION_PUBLIC_KEY", Pem.publicKey(renderProps.sessionPublicKey()));
        env.put("MOCO_RELEASE", app == null ? "container-skeleton-1" : app.getAppId() + "-" + app.getVersion());
        boolean retry = w.getRenderServiceId() != null;
        try {
            if (retry) {
                render.redeploy(w.getRenderServiceId(), rootDir, env);
            } else {
                RenderService s = render.createWebService(w.getId(), w.getPlan(), rootDir, env);
                w.attachService(s.id(), s.url(), clock.instant());
            }
        } catch (RenderException e) {
            record(w, actor, "provision", w.getStatus(), w.getStatus(), null, key, "Render 서비스 생성 실패 " + e.status() + ": " + e.getMessage());
            throw e;
        }
        WorkshopStatus from = w.moveTo(WorkshopStatus.PROVISIONING, clock.instant());
        record(w, actor, "provision", from, WorkshopStatus.PROVISIONING, null, key,
                (retry ? "환경 변수 갱신 후 다시 배포 " : "Render 서비스 생성 ") + w.getRenderServiceId() + " · " + rootDir);
        if (w.getSubdomain() != null && !WorkshopDomains.VERIFIED.equals(w.getDomainStatus())) {
            domains.connect(w, actor);
        }
        return w;
    }

    /** 승인된 앱 버전을 워크숍에 붙인다. 진행 중에는 바꿀 수 없다(동결). 서버가 이미 있으면 다시 만들기로 반영한다. */
    @Transactional
    public Workshop assignApp(String id, Long appVersionId, String actor) {
        Workshop w = get(id);
        if (w.getStatus() == WorkshopStatus.OPEN || w.getStatus() == WorkshopStatus.STARTING || w.getStatus() == WorkshopStatus.PROVISIONING) {
            throw new InvalidStateException("진행 중·전환 중인 워크숍에는 앱을 바꿀 수 없음 (배포 동결)");
        }
        AppVersion app = apps.findById(appVersionId).orElseThrow(() -> new NoSuchElementException("앱 버전 " + appVersionId + " 없음"));
        if (app.getStatus() != AppStatus.APPROVED) {
            throw new InvalidStateException("승인된 앱 버전만 배포할 수 있음 (지금 " + app.getStatus() + ")");
        }
        w.assignApp(app.getId(), clock.instant());
        record(w, actor, "assign-app", null, null, null, null, app.getAppId() + " v" + app.getVersion() + " 지정 — 서버 만들기로 반영");
        return w;
    }

    /** ready·closed → starting: resume을 보낸다. health check는 스케줄러가 확인한다. */
    @Transactional(noRollbackFor = RenderException.class)
    public Workshop start(String id, String actor, String key) {
        Workshop w = get(id);
        if (seen(key)) {
            return w;
        }
        require(w, WorkshopStatus.STARTING);
        try {
            render.resume(w.getRenderServiceId());
        } catch (RenderException e) {
            record(w, actor, "start", w.getStatus(), w.getStatus(), null, key, "resume 실패 " + e.status() + ": " + e.getMessage());
            throw e;
        }
        WorkshopStatus from = w.moveTo(WorkshopStatus.STARTING, clock.instant());
        record(w, actor, "start", from, WorkshopStatus.STARTING, null, key, "resume 요청 (202)");
        return w;
    }

    /** open·starting → closed: suspend를 보낸다. 다른 워크숍 서버에는 영향이 없다. */
    @Transactional(noRollbackFor = RenderException.class)
    public Workshop stop(String id, String actor, String reason, String key) {
        Workshop w = get(id);
        if (seen(key)) {
            return w;
        }
        require(w, WorkshopStatus.CLOSED);
        if (!SYSTEM.equals(actor) && (reason == null || reason.isBlank())) {
            throw new InvalidStateException("직접 끌 때는 사유가 필요함");
        }
        try {
            render.suspend(w.getRenderServiceId());
        } catch (RenderException e) {
            record(w, actor, "stop", w.getStatus(), w.getStatus(), reason, key, "suspend 실패 " + e.status() + ": " + e.getMessage());
            throw e;
        }
        WorkshopStatus from = w.moveTo(WorkshopStatus.CLOSED, clock.instant());
        record(w, actor, "stop", from, WorkshopStatus.CLOSED, reason, key, "suspend 요청 (202)");
        return w;
    }

    /** 스케줄러가 1분마다 부른다. 실패한 워크숍이 있어도 나머지는 계속 처리한다. */
    @Transactional(noRollbackFor = RenderException.class)
    public void tick(String workshopId) {
        Workshop w = get(workshopId);
        Instant now = clock.instant();
        switch (w.getStatus()) {
            case PROVISIONING -> {
                String deploy = render.latestDeployStatus(w.getRenderServiceId());
                if ("live".equals(deploy)) {
                    render.suspend(w.getRenderServiceId());
                    int retired = gatewayTokens.retireOlder(w.getId());
                    WorkshopStatus from = w.moveTo(WorkshopStatus.READY, now);
                    record(w, SYSTEM, "provisioned", from, WorkshopStatus.READY, null, null,
                            "첫 배포 완료 → 끔" + (retired > 0 ? " · 이전 게이트웨이 토큰 " + retired + "개 폐기" : ""));
                } else if (deploy.endsWith("failed") || "canceled".equals(deploy)) {
                    WorkshopStatus from = w.moveTo(WorkshopStatus.DRAFT, now);
                    record(w, SYSTEM, "provisioned", from, WorkshopStatus.DRAFT, null, null, "첫 배포 실패: " + deploy);
                }
            }
            case STARTING -> {
                if (w.getRenderUrl() != null && render.healthy(w.getRenderUrl())) {
                    WorkshopStatus from = w.moveTo(WorkshopStatus.OPEN, now);
                    long secs = w.getStartRequestedAt() == null ? -1 : java.time.Duration.between(w.getStartRequestedAt(), now).toSeconds();
                    record(w, SYSTEM, "health", from, WorkshopStatus.OPEN, null, null, "health check 통과 (" + secs + "초)");
                } else if (w.getStartRequestedAt() != null && now.isAfter(w.getStartRequestedAt().plus(props.startTimeout()))) {
                    render.suspend(w.getRenderServiceId());
                    WorkshopStatus from = w.moveTo(WorkshopStatus.READY, now);
                    record(w, SYSTEM, "health", from, WorkshopStatus.READY, null, null, "health check 시간 초과 → 끄고 대기로 되돌림");
                }
            }
            case READY -> {
                if (w.isAutoSchedule() && !now.isBefore(w.getStartAt().minus(props.startLead()))) {
                    start(w.getId(), SYSTEM, null);
                }
            }
            case OPEN -> {
                if (w.isAutoSchedule() && now.isAfter(w.getEndAt().plus(props.stopGrace()))) {
                    stop(w.getId(), SYSTEM, "종료 시각 경과", null);
                }
            }
            default -> {
            }
        }
    }

    private boolean seen(String key) {
        return key != null && !key.isBlank() && events.findByIdempotencyKey(key).isPresent();
    }

    private static void require(Workshop w, WorkshopStatus to) {
        if (!w.getStatus().next().contains(to)) {
            throw new InvalidStateException("지금 상태(" + w.getStatus() + ")에서는 " + to + "로 바꿀 수 없음");
        }
        if (to != WorkshopStatus.PROVISIONING && w.getRenderServiceId() == null) {
            throw new InvalidStateException("Render 서비스가 아직 없음 — 먼저 서버를 만듦");
        }
    }

    private static void requirePlan(String plan) {
        if (!PLANS.contains(plan)) {
            throw new IllegalArgumentException("plan은 " + PLANS + " 중 하나");
        }
    }

    private void record(Workshop w, String actor, String action, WorkshopStatus from, WorkshopStatus to,
                        String reason, String key, String result) {
        events.save(new WorkshopEvent(w.getId(), clock.instant(), actor, action, from, to, reason,
                key == null || key.isBlank() ? null : key, result));
    }

    private static <T> T or(T value, T fallback) {
        return value == null ? fallback : value;
    }
}
