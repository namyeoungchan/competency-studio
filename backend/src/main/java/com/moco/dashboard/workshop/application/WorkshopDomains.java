package com.moco.dashboard.workshop.application;

import com.moco.dashboard.dns.DnsException;
import com.moco.dashboard.dns.DnsLeftover;
import com.moco.dashboard.dns.DnsLeftoverRepository;
import com.moco.dashboard.dns.DnsProperties;
import com.moco.dashboard.dns.DnsZone;
import com.moco.dashboard.dns.Route53Client;
import com.moco.dashboard.render.RenderClient;
import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.Workshop;
import com.moco.dashboard.workshop.domain.WorkshopEvent;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import com.moco.dashboard.workshop.infrastructure.WorkshopEventRepository;
import com.moco.dashboard.workshop.infrastructure.WorkshopRepository;
import java.net.URI;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 워크숍 참가 주소(<이름>.<기본 도메인>). 연결 = Render 커스텀 도메인 + Route 53 CNAME(→ 워크숍 서버 onrender 주소).
 * 같은 이름에 다른 레코드가 있으면 덮어쓰지 않고 실패로 둔다. 대시보드는 DNS 레코드를 지우지 않는다: 주소를 뗄 때는 Render 도메인만 떼고
 * 남은 CNAME을 dns_leftovers에 적는다. 그 CNAME이 가리키는 Render 서버는 DNS 관리자가 레코드를 지울 때까지 지우지 않아
 * 이름만 남아 남이 가로채는 일(서브도메인 탈취)을 막는다.
 */
@Service
public class WorkshopDomains {

    public static final String PENDING = "PENDING";
    public static final String VERIFIED = "VERIFIED";
    public static final String FAILED = "FAILED";
    /** DNS가 준비되지 않아 실패한 연결. DNS가 준비되면 스케줄러가 다시 연결한다. */
    public static final String NO_DNS = "DNS 준비 안 됨";
    private static final Pattern NAME = Pattern.compile("[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])");

    private final WorkshopRepository workshops;
    private final WorkshopEventRepository events;
    private final RenderClient render;
    private final Route53Client route53;
    private final DnsProperties dns;
    private final DnsZone zone;
    private final DnsLeftoverRepository leftovers;
    private final Clock clock;

    public WorkshopDomains(WorkshopRepository workshops, WorkshopEventRepository events, RenderClient render, Route53Client route53,
                           DnsProperties dns, DnsZone zone, DnsLeftoverRepository leftovers, Clock clock) {
        this.workshops = workshops;
        this.events = events;
        this.render = render;
        this.route53 = route53;
        this.dns = dns;
        this.zone = zone;
        this.leftovers = leftovers;
        this.clock = clock;
    }

    /** 주소 이름을 정하거나 바꾼다(빈 값이면 뗌). 서버가 이미 있으면 바로 연결한다. 진행 중에는 바꿀 수 없다. */
    @Transactional(noRollbackFor = {RenderException.class, DnsException.class})
    public Workshop assign(String id, String raw, String actor) {
        Workshop w = workshops.findById(id).orElseThrow(() -> new NoSuchElementException("워크숍 " + id + " 없음"));
        String name = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
        if (name.equals(w.getSubdomain() == null ? "" : w.getSubdomain())) {
            return w;
        }
        if (w.getStatus() == WorkshopStatus.OPEN || w.getStatus() == WorkshopStatus.STARTING) {
            throw new InvalidStateException("진행 중에는 주소를 바꿀 수 없음 — 참가자에게 나간 링크가 끊김");
        }
        if (!name.isEmpty()) {
            if (!NAME.matcher(name).matches()) {
                throw new IllegalArgumentException("주소는 영소문자·숫자·하이픈 3~40자 (하이픈으로 시작·끝나지 않음)");
            }
            if (reserved().contains(name)) {
                throw new IllegalArgumentException("'" + name + "'은 회사에서 쓰는 이름이라 쓸 수 없음");
            }
            if (workshops.existsBySubdomainAndIdNot(name, id)) {
                throw new InvalidStateException("다른 워크숍이 이미 쓰는 주소");
            }
        }
        if (w.getSubdomain() != null && w.getDomainStatus() != null && !FAILED.equals(w.getDomainStatus())) {
            disconnect(w);
        }
        w.setSubdomain(name.isEmpty() ? null : name, clock.instant());
        record(w, actor, name.isEmpty() ? "주소 뗌" : "주소 이름 " + dns.fqdn(name));
        if (!name.isEmpty() && w.getRenderServiceId() != null) {
            connect(w, actor);
        }
        return w;
    }

    /** Render 커스텀 도메인을 붙이고 CNAME을 만든다. 실패하면 상태만 FAILED로 두고 워크숍 작업은 계속된다. */
    public void connect(Workshop w, String actor) {
        if (w.getSubdomain() == null || w.getRenderServiceId() == null || w.getRenderUrl() == null) {
            return;
        }
        String fqdn = dns.fqdn(w.getSubdomain());
        java.util.Optional<String> z = zone.zoneId();
        if (z.isEmpty()) {
            fail(w, actor, NO_DNS + " — " + zone.status().get("error") + " (준비되면 자동으로 다시 연결)");
            return;
        }
        String target = URI.create(w.getRenderUrl()).getHost();
        try {
            List<Route53Client.DnsRecord> existing = route53.records(z.get(), fqdn);
            boolean alreadyOurs = !existing.isEmpty()
                    && existing.stream().allMatch(r -> "CNAME".equals(r.type()) && r.values().equals(List.of(target)));
            if (!existing.isEmpty() && !alreadyOurs) {
                fail(w, actor, fqdn + "에 이미 다른 레코드가 있음 (" + existing.get(0).type() + ") — 덮어쓰지 않음, 다른 이름을 고름");
                return;
            }
            render.addCustomDomain(w.getRenderServiceId(), fqdn);
            if (alreadyOurs) {
                record(w, actor, fqdn + " CNAME이 이미 이 서버를 가리킴 — DNS 변경 없이 인증 진행");
            } else {
                route53.createCname(z.get(), fqdn, target);
                record(w, actor, "주소 연결 요청 " + fqdn + " → " + target);
            }
            w.domain(PENDING, "인증·인증서 발급 대기", clock.instant());
        } catch (RenderException | DnsException e) {
            fail(w, actor, "주소 연결 실패: " + e.getMessage());
        }
    }

    /** 스케줄러가 부른다: Render가 도메인을 인증했으면 사용 가능으로 바꾼다. */
    @Transactional(noRollbackFor = {RenderException.class, DnsException.class})
    public void check(String id) {
        Workshop w = workshops.findById(id).orElse(null);
        if (w == null || !PENDING.equals(w.getDomainStatus()) || w.getRenderServiceId() == null) {
            return;
        }
        String fqdn = dns.fqdn(w.getSubdomain());
        String status = render.customDomainStatus(w.getRenderServiceId(), fqdn);
        if ("verified".equals(status) && render.servesHttps(fqdn)) {
            w.domain(VERIFIED, null, clock.instant());
            record(w, "자동 일정", "주소 사용 가능 https://" + fqdn);
        } else if ("verified".equals(status)) {
            if (!"인증서 발급 중".equals(w.getDomainNote())) {
                w.domain(PENDING, "인증서 발급 중", clock.instant());
            }
        } else if (status == null) {
            fail(w, "자동 일정", "Render에 " + fqdn + " 도메인이 없음 — 서버 다시 배포로 다시 연결");
        }
    }

    /** 실패한 연결을 다시 시도한다 (화면의 "다시 연결"). */
    @Transactional(noRollbackFor = {RenderException.class, DnsException.class})
    public Workshop retry(String id, String actor) {
        Workshop w = workshops.findById(id).orElseThrow(() -> new NoSuchElementException("워크숍 " + id + " 없음"));
        if (w.getSubdomain() == null || w.getRenderServiceId() == null) {
            throw new InvalidStateException("주소 이름과 서버가 있어야 연결할 수 있음");
        }
        if (!VERIFIED.equals(w.getDomainStatus())) {
            connect(w, actor);
        }
        return w;
    }

    /** DNS가 준비되지 않아 실패했던 연결을 다시 시도한다. 스케줄러와 Zone 저장 직후에 부른다. */
    @Transactional(noRollbackFor = {RenderException.class, DnsException.class})
    public int retryWaiting(String actor) {
        if (zone.zoneId().isEmpty()) {
            return 0;
        }
        int n = 0;
        for (Workshop w : workshops.findByDomainStatus(FAILED)) {
            if (w.getDomainNote() != null && w.getDomainNote().startsWith(NO_DNS) && w.getRenderServiceId() != null) {
                connect(w, actor);
                n++;
            }
        }
        return n;
    }

    /** 워크숍을 지우기 전에 주소를 뗀다. Render 도메인과 대시보드가 만든 CNAME만 지운다. 실패하면 예외로 삭제를 멈춘다. */
    public void release(Workshop w, String actor) {
        if (w.getSubdomain() == null) {
            return;
        }
        String fqdn = dns.fqdn(w.getSubdomain());
        disconnect(w);
        w.setSubdomain(null, clock.instant());
        record(w, actor, "주소 뗌 " + fqdn);
    }

    /**
     * 주소를 뗀다. DNS는 지우지 않는다: 이 서버를 가리키는 CNAME이 남아 있으면 "정리할 DNS"로 적고, Render 도메인만 뗀다.
     * DNS 조회가 안 되면(Zone 미설정) 남은 레코드가 있을 수 있다고 보고 똑같이 적는다.
     */
    private void disconnect(Workshop w) {
        String fqdn = dns.fqdn(w.getSubdomain());
        if (w.getRenderUrl() != null) {
            String target = URI.create(w.getRenderUrl()).getHost();
            java.util.Optional<String> z = zone.zoneId();
            boolean remains = z.isEmpty() || route53.records(z.get(), fqdn).stream()
                    .anyMatch(r -> "CNAME".equals(r.type()) && r.values().equals(List.of(target)));
            if (remains && !leftovers.existsByNameAndResolvedAtIsNull(fqdn)) {
                leftovers.save(new DnsLeftover(fqdn, target, w.getRenderServiceId(), w.getId(), clock.instant()));
                record(w, "자동 일정", "DNS 정리 필요: " + fqdn + " CNAME → " + target + " (DNS 관리자가 지우면 서버 정리)");
            }
        }
        if (w.getRenderServiceId() != null) {
            render.removeCustomDomain(w.getRenderServiceId(), fqdn);
        }
    }

    /** 이 서버를 가리키는 정리 안 된 CNAME이 있는지 (있으면 서버를 지우지 않고 꺼 둔다). */
    public boolean heldByDns(String renderServiceId) {
        return renderServiceId != null && leftovers.existsByRenderServiceIdAndResolvedAtIsNull(renderServiceId);
    }

    /** 정리할 DNS 목록 (화면용). */
    public List<DnsLeftover> openLeftovers() {
        return leftovers.findByResolvedAtIsNullOrderByIdAsc();
    }

    /**
     * 스케줄러가 부른다: DNS 관리자가 CNAME을 지웠는지 확인하고, 지웠으면 정리 완료로 표시한다.
     * 삭제된 워크숍의 서버를 더 이상 가리키는 이름이 없으면 그 서버를 지운다.
     */
    @Transactional(noRollbackFor = {RenderException.class, DnsException.class})
    public int sweepLeftovers() {
        java.util.Optional<String> z = zone.zoneId();
        if (z.isEmpty()) {
            return 0;
        }
        int resolved = 0;
        for (DnsLeftover l : leftovers.findByResolvedAtIsNullOrderByIdAsc()) {
            boolean gone = route53.records(z.get(), l.getName()).stream()
                    .noneMatch(r -> "CNAME".equals(r.type()) && r.values().equals(List.of(l.getTarget())));
            if (!gone) {
                continue;
            }
            l.resolve(clock.instant());
            resolved++;
            Workshop w = workshops.findById(l.getWorkshopId()).orElse(null);
            if (w != null) {
                record(w, "자동 일정", "DNS 정리 확인: " + l.getName() + " 레코드가 지워짐");
            }
            if (w != null && w.getStatus() == WorkshopStatus.DELETED && l.getRenderServiceId() != null
                    && !leftovers.existsByRenderServiceIdAndResolvedAtIsNull(l.getRenderServiceId())) {
                render.deleteService(l.getRenderServiceId());
                record(w, "자동 일정", "주소를 가리키는 DNS가 없어져 꺼 두었던 서버 " + l.getRenderServiceId() + " 삭제");
            }
        }
        return resolved;
    }

    private List<String> reserved() {
        return dns.reserved() == null ? List.of() : dns.reserved().stream().map(s -> s.strip().toLowerCase(Locale.ROOT)).toList();
    }

    private void fail(Workshop w, String actor, String note) {
        w.domain(FAILED, note, clock.instant());
        record(w, actor, note);
    }

    private void record(Workshop w, String actor, String result) {
        events.save(new WorkshopEvent(w.getId(), clock.instant(), actor, "domain", null, null, null, null, result));
    }
}
