package com.moco.dashboard.workshop.domain;

import java.util.Set;

/** 워크숍 상태. docs/operations/control-plane.md의 상태 전환과 같다 (첫 버전은 정산·보관 전까지). */
public enum WorkshopStatus {
    DRAFT, PROVISIONING, READY, STARTING, OPEN, CLOSED,
    /** 삭제됨: 서버·주소·참가자 데이터는 지우고, 사용량·감사 기록 때문에 행은 남긴다. 목록에 보이지 않는다. */
    DELETED;

    public Set<WorkshopStatus> next() {
        return switch (this) {
            case DRAFT -> Set.of(PROVISIONING, DELETED);
            case PROVISIONING -> Set.of(READY, DRAFT);
            case READY -> Set.of(STARTING, PROVISIONING, DELETED);
            case STARTING -> Set.of(OPEN, READY, CLOSED);
            case OPEN -> Set.of(CLOSED);
            case CLOSED -> Set.of(STARTING, PROVISIONING, DELETED);
            case DELETED -> Set.of();
        };
    }
}
