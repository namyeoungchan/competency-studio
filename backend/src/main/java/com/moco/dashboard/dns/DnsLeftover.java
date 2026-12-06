package com.moco.dashboard.dns;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 대시보드가 만들었지만 지우지 않고 남긴 CNAME. DNS 관리자가 지우면 resolvedAt이 채워진다. */
@Entity
@Table(name = "dns_leftovers")
public class DnsLeftover {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String name;
    private String target;
    private String renderServiceId;
    private String workshopId;
    private Instant createdAt;
    private Instant resolvedAt;

    protected DnsLeftover() {
    }

    public DnsLeftover(String name, String target, String renderServiceId, String workshopId, Instant now) {
        this.name = name;
        this.target = target;
        this.renderServiceId = renderServiceId;
        this.workshopId = workshopId;
        this.createdAt = now;
    }

    public void resolve(Instant now) {
        this.resolvedAt = now;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getTarget() { return target; }
    public String getRenderServiceId() { return renderServiceId; }
    public String getWorkshopId() { return workshopId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getResolvedAt() { return resolvedAt; }
}
