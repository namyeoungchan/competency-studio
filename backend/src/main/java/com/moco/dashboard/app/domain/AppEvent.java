package com.moco.dashboard.app.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "app_events")
public class AppEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long appVersionId;
    private Instant at;
    private String actor;
    private String action;
    private String result;

    protected AppEvent() {
    }

    public AppEvent(Long appVersionId, Instant at, String actor, String action, String result) {
        this.appVersionId = appVersionId;
        this.at = at;
        this.actor = actor;
        this.action = action;
        this.result = result.length() > 300 ? result.substring(0, 300) : result;
    }

    public Long getId() { return id; }
    public Long getAppVersionId() { return appVersionId; }
    public Instant getAt() { return at; }
    public String getActor() { return actor; }
    public String getAction() { return action; }
    public String getResult() { return result; }
}
