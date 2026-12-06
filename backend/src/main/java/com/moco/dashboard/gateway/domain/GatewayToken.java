package com.moco.dashboard.gateway.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 워크숍×앱 범위의 게이트웨이 토큰. 원문은 배포 때 환경 변수로만 넘기고 여기에는 SHA-256만 둔다. */
@Entity
@Table(name = "gateway_tokens")
public class GatewayToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String workshopId;
    private String appId;
    private String tokenHash;
    private Instant issuedAt;
    private Instant revokedAt;

    protected GatewayToken() {
    }

    public GatewayToken(String workshopId, String appId, String tokenHash, Instant issuedAt) {
        this.workshopId = workshopId;
        this.appId = appId;
        this.tokenHash = tokenHash;
        this.issuedAt = issuedAt;
    }

    public void revoke(Instant now) {
        if (revokedAt == null) {
            revokedAt = now;
        }
    }

    public Long getId() { return id; }
    public String getWorkshopId() { return workshopId; }
    public String getAppId() { return appId; }
    public Instant getIssuedAt() { return issuedAt; }
    public Instant getRevokedAt() { return revokedAt; }
}
