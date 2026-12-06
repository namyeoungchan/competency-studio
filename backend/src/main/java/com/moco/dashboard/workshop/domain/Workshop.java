package com.moco.dashboard.workshop.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

@Entity
@Table(name = "workshops")
public class Workshop {

    @Id
    private String id;
    private String customer;
    private String title;
    private Instant startAt;
    private Instant endAt;
    private int participantsPlanned;
    private long budgetKrw;
    private String plan;
    @Enumerated(EnumType.STRING)
    private WorkshopStatus status;
    private boolean autoSchedule;
    private String renderServiceId;
    private String renderUrl;
    private Instant startRequestedAt;
    private Long appVersionId;
    private String subdomain;
    private String domainStatus;
    private String domainNote;
    @Column(updatable = false)
    private Instant createdAt;
    private Instant updatedAt;
    @Version
    private long version;

    protected Workshop() {
    }

    public Workshop(String id, String customer, String title, Instant startAt, Instant endAt,
                    int participantsPlanned, long budgetKrw, String plan, boolean autoSchedule, Instant now) {
        this.id = id;
        this.status = WorkshopStatus.DRAFT;
        this.createdAt = now;
        this.updatedAt = now;
        this.autoSchedule = autoSchedule;
        reschedule(customer, title, startAt, endAt, participantsPlanned, budgetKrw, plan, now);
    }

    /** 상태를 바꾼다. 허용되지 않은 전환이면 InvalidStateException. */
    public WorkshopStatus moveTo(WorkshopStatus to, Instant now) {
        if (!status.next().contains(to)) {
            throw new InvalidStateException("지금 상태(" + status + ")에서는 " + to + "로 바꿀 수 없음");
        }
        WorkshopStatus from = status;
        status = to;
        updatedAt = now;
        if (to == WorkshopStatus.STARTING) {
            startRequestedAt = now;
        }
        return from;
    }

    public final void reschedule(String customer, String title, Instant startAt, Instant endAt,
                                 int participantsPlanned, long budgetKrw, String plan, Instant now) {
        if (!endAt.isAfter(startAt)) {
            throw new IllegalArgumentException("종료 시각은 시작 시각보다 뒤여야 함");
        }
        this.customer = customer;
        this.title = title;
        this.startAt = startAt;
        this.endAt = endAt;
        this.participantsPlanned = participantsPlanned;
        this.budgetKrw = budgetKrw;
        this.plan = plan;
        this.updatedAt = now;
    }

    public void attachService(String serviceId, String url, Instant now) {
        this.renderServiceId = serviceId;
        this.renderUrl = url;
        this.updatedAt = now;
    }

    public void assignApp(Long appVersionId, Instant now) {
        this.appVersionId = appVersionId;
        this.updatedAt = now;
    }

    /** 참가 주소 이름을 바꾼다. 연결 상태는 지운다(새로 연결해야 함). */
    public void setSubdomain(String subdomain, Instant now) {
        this.subdomain = subdomain;
        this.domainStatus = null;
        this.domainNote = null;
        this.updatedAt = now;
    }

    public void domain(String status, String note, Instant now) {
        this.domainStatus = status;
        this.domainNote = note == null || note.length() <= 200 ? note : note.substring(0, 200);
        this.updatedAt = now;
    }

    public void setAutoSchedule(boolean autoSchedule, Instant now) {
        this.autoSchedule = autoSchedule;
        this.updatedAt = now;
    }

    public String getId() { return id; }
    public String getCustomer() { return customer; }
    public String getTitle() { return title; }
    public Instant getStartAt() { return startAt; }
    public Instant getEndAt() { return endAt; }
    public int getParticipantsPlanned() { return participantsPlanned; }
    public long getBudgetKrw() { return budgetKrw; }
    public String getPlan() { return plan; }
    public WorkshopStatus getStatus() { return status; }
    public boolean isAutoSchedule() { return autoSchedule; }
    public String getRenderServiceId() { return renderServiceId; }
    public String getRenderUrl() { return renderUrl; }
    public Instant getStartRequestedAt() { return startRequestedAt; }
    public Long getAppVersionId() { return appVersionId; }
    public String getSubdomain() { return subdomain; }
    public String getDomainStatus() { return domainStatus; }
    public String getDomainNote() { return domainNote; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
