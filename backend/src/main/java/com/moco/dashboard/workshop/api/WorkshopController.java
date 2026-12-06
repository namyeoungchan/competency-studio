package com.moco.dashboard.workshop.api;

import com.moco.dashboard.render.RenderClient;
import com.moco.dashboard.render.RenderService;
import com.moco.dashboard.workshop.application.WorkshopService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 요청 검증과 HTTP 변환만 맡는다. 상태 전환 규칙은 WorkshopService. */
@RestController
@RequestMapping("/api")
public class WorkshopController {

    private final WorkshopService service;
    private final RenderClient render;
    private final com.moco.dashboard.workshop.application.WorkshopDomains domains;
    private final com.moco.dashboard.dns.DnsProperties dns;

    private final com.moco.dashboard.dns.DnsZone zone;

    public WorkshopController(WorkshopService service, RenderClient render, com.moco.dashboard.workshop.application.WorkshopDomains domains,
                              com.moco.dashboard.dns.DnsProperties dns, com.moco.dashboard.dns.DnsZone zone) {
        this.service = service;
        this.render = render;
        this.domains = domains;
        this.dns = dns;
        this.zone = zone;
    }

    @GetMapping("/workshops")
    public List<WorkshopView> list() {
        return service.list().stream().map(WorkshopView::of).toList();
    }

    @PostMapping("/workshops")
    @ResponseStatus(HttpStatus.CREATED)
    public WorkshopView create(@Valid @RequestBody WorkshopRequests.Create req, Principal who) {
        return WorkshopView.of(service.create(req.toCommand(), who.getName()));
    }

    @GetMapping("/workshops/{id}")
    public WorkshopView get(@PathVariable String id) {
        return WorkshopView.of(service.get(id));
    }

    @PatchMapping("/workshops/{id}")
    public WorkshopView update(@PathVariable String id, @Valid @RequestBody WorkshopRequests.Update req, Principal who) {
        return WorkshopView.of(service.update(id, req.toCommand(), who.getName()));
    }

    @PostMapping("/workshops/{id}/provision")
    public WorkshopView provision(@PathVariable String id, Principal who,
                                  @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        return WorkshopView.of(service.provision(id, who.getName(), key));
    }

    @PostMapping("/workshops/{id}/start")
    public WorkshopView start(@PathVariable String id, Principal who,
                              @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        return WorkshopView.of(service.start(id, who.getName(), key));
    }

    @PostMapping("/workshops/{id}/stop")
    public WorkshopView stop(@PathVariable String id, @Valid @RequestBody WorkshopRequests.Stop req, Principal who,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        return WorkshopView.of(service.stop(id, who.getName(), req.reason(), key));
    }

    record AssignApp(@jakarta.validation.constraints.NotNull Long appVersionId) {
    }

    @PostMapping("/workshops/{id}/app")
    public WorkshopView assignApp(@PathVariable String id, @Valid @RequestBody AssignApp req, Principal who) {
        return WorkshopView.of(service.assignApp(id, req.appVersionId(), who.getName()));
    }

    record Delete(@jakarta.validation.constraints.NotBlank String confirmId, @jakarta.validation.constraints.Size(max = 200) String reason) {
    }

    /** 워크숍 삭제. 확인용으로 워크숍 ID를 다시 받는다. */
    @org.springframework.web.bind.annotation.DeleteMapping("/workshops/{id}")
    public WorkshopView delete(@PathVariable String id, @Valid @RequestBody Delete req, Principal who) {
        return WorkshopView.of(service.delete(id, req.confirmId(), req.reason(), who.getName()));
    }

    record Domain(@jakarta.validation.constraints.Size(max = 40) String subdomain) {
    }

    /** 참가 주소 이름 (<이름>.<기본 도메인>). 빈 값이면 뗀다. */
    @org.springframework.web.bind.annotation.PutMapping("/workshops/{id}/domain")
    public WorkshopView domain(@PathVariable String id, @Valid @RequestBody Domain req, Principal who) {
        return WorkshopView.of(domains.assign(id, req.subdomain(), who.getName()));
    }

    /** 화면에 필요한 설정 (주소 뒤에 붙는 기본 도메인, DNS 연결 가능 여부). */
    @GetMapping("/settings")
    public java.util.Map<String, Object> settings() {
        java.util.Map<String, Object> dnsStatus = zone.status();
        return java.util.Map.of("baseDomain", dns.baseDomain() == null ? "" : dns.baseDomain(),
                "dnsConfigured", Boolean.TRUE.equals(dnsStatus.get("ready")), "dns", dnsStatus);
    }

    record ZoneRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 60) String hostedZoneId) {
    }

    /** Route 53 Zone ID를 화면에서 넣는다. 확인 후 저장하고, DNS를 기다리던 주소를 바로 다시 연결한다. */
    @org.springframework.web.bind.annotation.PutMapping("/settings/dns")
    public java.util.Map<String, Object> saveZone(@Valid @RequestBody ZoneRequest req, Principal who) {
        zone.save(req.hostedZoneId(), who.getName());
        int retried = domains.retryWaiting(who.getName());
        return java.util.Map.of("dns", zone.status(), "retried", retried);
    }

    public record LeftoverView(String name, String target, String workshopId, java.time.Instant createdAt) {
    }

    /** DNS 관리자가 지워야 할 CNAME 목록 (대시보드는 DNS를 지우지 않음). */
    @GetMapping("/dns/leftovers")
    public List<LeftoverView> leftovers() {
        return domains.openLeftovers().stream().map(l -> new LeftoverView(l.getName(), l.getTarget(), l.getWorkshopId(), l.getCreatedAt())).toList();
    }

    @PostMapping("/workshops/{id}/domain/retry")
    public WorkshopView retryDomain(@PathVariable String id, Principal who) {
        return WorkshopView.of(domains.retry(id, who.getName()));
    }

    @GetMapping("/workshops/{id}/events")
    public List<EventView> events(@PathVariable String id) {
        return service.events(id).stream().map(EventView::of).toList();
    }

    @GetMapping("/audit")
    public List<EventView> audit() {
        return service.audit().stream().map(EventView::of).toList();
    }

    /** Render 워크스페이스의 실제 서비스 목록 (읽기 전용). */
    @GetMapping("/render/services")
    public List<RenderService> renderServices() {
        return render.list();
    }
}
