package com.moco.dashboard.workshop.application;

import com.moco.dashboard.app.application.AppService;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import com.moco.dashboard.workshop.infrastructure.WorkshopRepository;
import java.util.EnumSet;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 1분마다 진행 중인 전환을 확인하고 자동 일정을 실행한다. 대시보드가 상시 켜져 있어야 동작한다. */
@Component
public class WorkshopScheduler {

    private static final Logger LOG = LoggerFactory.getLogger(WorkshopScheduler.class);
    private final WorkshopRepository workshops;
    private final WorkshopService service;
    private final AppService apps;
    private final WorkshopDomains domains;

    public WorkshopScheduler(WorkshopRepository workshops, WorkshopService service, AppService apps, WorkshopDomains domains) {
        this.workshops = workshops;
        this.service = service;
        this.apps = apps;
        this.domains = domains;
    }

    @Scheduled(fixedDelayString = "${workshop.tick:PT1M}", initialDelayString = "PT20S")
    public void run() {
        var active = EnumSet.of(WorkshopStatus.PROVISIONING, WorkshopStatus.READY, WorkshopStatus.STARTING, WorkshopStatus.OPEN);
        for (var w : workshops.findByStatusIn(active)) {
            try {
                service.tick(w.getId());
            } catch (RuntimeException e) {
                LOG.warn("tick {} 실패: {}", w.getId(), e.getMessage());
            }
        }
        try {
            domains.sweepLeftovers();
        } catch (RuntimeException e) {
            LOG.warn("DNS 정리 확인 실패: {}", e.getMessage());
        }
        try {
            domains.retryWaiting("자동 일정");
        } catch (RuntimeException e) {
            LOG.warn("주소 다시 연결 실패: {}", e.getMessage());
        }
        for (var w : workshops.findByDomainStatus(WorkshopDomains.PENDING)) {
            try {
                domains.check(w.getId());
            } catch (RuntimeException e) {
                LOG.warn("주소 확인 {} 실패: {}", w.getId(), e.getMessage());
            }
        }
        for (Long id : apps.pendingBuilds()) {
            try {
                apps.tick(id);
            } catch (RuntimeException e) {
                LOG.warn("앱 빌드 확인 {} 실패: {}", id, e.getMessage());
            }
        }
    }
}
