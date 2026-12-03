package com.moco.dashboard.workshop.domain;

import java.util.Set;

/** 워크숍 상태. docs/operations/control-plane.md의 상태 전환과 같다 (첫 버전은 정산·보관 전까지). */
public enum WorkshopStatus {
    DRAFT, PROVISIONING, READY, STARTING, OPEN, CLOSED;

    public Set<WorkshopStatus> next() {
        return switch (this) {
            case DRAFT -> Set.of(PROVISIONING);
            case PROVISIONING -> Set.of(READY, DRAFT);
            case READY -> Set.of(STARTING, PROVISIONING);
            case STARTING -> Set.of(OPEN, READY, CLOSED);
            case OPEN -> Set.of(CLOSED);
            case CLOSED -> Set.of(STARTING, PROVISIONING);
        };
    }
}
