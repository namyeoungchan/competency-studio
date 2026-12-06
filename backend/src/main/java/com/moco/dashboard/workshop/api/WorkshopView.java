package com.moco.dashboard.workshop.api;

import com.moco.dashboard.workshop.domain.Workshop;
import java.time.Instant;

public record WorkshopView(String id, String customer, String title, Instant startAt, Instant endAt,
                           int participantsPlanned, long budgetKrw, String plan, String status, boolean autoSchedule,
                           String renderServiceId, String renderUrl, Long appVersionId, String subdomain, String domainStatus,
                           String domainNote, Instant updatedAt) {

    static WorkshopView of(Workshop w) {
        return new WorkshopView(w.getId(), w.getCustomer(), w.getTitle(), w.getStartAt(), w.getEndAt(),
                w.getParticipantsPlanned(), w.getBudgetKrw(), w.getPlan(), w.getStatus().name(), w.isAutoSchedule(),
                w.getRenderServiceId(), w.getRenderUrl(), w.getAppVersionId(), w.getSubdomain(), w.getDomainStatus(),
                w.getDomainNote(), w.getUpdatedAt());
    }
}
