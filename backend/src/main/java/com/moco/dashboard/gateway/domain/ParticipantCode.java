package com.moco.dashboard.gateway.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 참가 코드. 개인 식별 정보가 아니며, 코드와 실명의 대응표는 고객사만 가진다. */
@Entity
@Table(name = "participant_codes")
public class ParticipantCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String workshopId;
    private String code;
    private Instant issuedAt;
    private Instant firstSeenAt;

    protected ParticipantCode() {
    }

    public ParticipantCode(String workshopId, String code, Instant issuedAt) {
        this.workshopId = workshopId;
        this.code = code;
        this.issuedAt = issuedAt;
    }

    public void seen(Instant now) {
        if (firstSeenAt == null) {
            firstSeenAt = now;
        }
    }

    public String getWorkshopId() { return workshopId; }
    public String getCode() { return code; }
    public Instant getIssuedAt() { return issuedAt; }
    public Instant getFirstSeenAt() { return firstSeenAt; }
}
