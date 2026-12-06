package com.moco.dashboard.settings;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 화면에서 바꾸는 운영 설정 한 건. 비밀값은 두지 않는다. */
@Entity
@Table(name = "app_settings")
public class Setting {

    @Id
    private String settingKey;
    private String settingValue;
    private Instant updatedAt;
    private String updatedBy;

    protected Setting() {
    }

    public Setting(String name, String value, Instant now, String by) {
        this.settingKey = name;
        set(value, now, by);
    }

    public final void set(String value, Instant now, String by) {
        this.settingValue = value;
        this.updatedAt = now;
        this.updatedBy = by;
    }

    public String getValue() { return settingValue; }
    public Instant getUpdatedAt() { return updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
}
