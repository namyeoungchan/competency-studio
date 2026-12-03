package com.moco.dashboard.workshop.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 감사 기록. 상태를 바꾸거나 바꾸려 한 모든 시도를 남긴다. */
@Entity
@Table(name = "workshop_events")
public class WorkshopEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String workshopId;
    private Instant at;
    private String actor;
    private String action;
    private String fromStatus;
    private String toStatus;
    private String reason;
    private String idempotencyKey;
    private String result;

    protected WorkshopEvent() {
    }

    public WorkshopEvent(String workshopId, Instant at, String actor, String action, WorkshopStatus from,
                         WorkshopStatus to, String reason, String idempotencyKey, String result) {
        this.workshopId = workshopId;
        this.at = at;
        this.actor = actor;
        this.action = action;
        this.fromStatus = from == null ? null : from.name();
        this.toStatus = to == null ? null : to.name();
        this.reason = reason;
        this.idempotencyKey = idempotencyKey;
        this.result = result.length() > 300 ? result.substring(0, 300) : result;
    }

    public Long getId() { return id; }
    public String getWorkshopId() { return workshopId; }
    public Instant getAt() { return at; }
    public String getActor() { return actor; }
    public String getAction() { return action; }
    public String getFromStatus() { return fromStatus; }
    public String getToStatus() { return toStatus; }
    public String getReason() { return reason; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public String getResult() { return result; }
}
