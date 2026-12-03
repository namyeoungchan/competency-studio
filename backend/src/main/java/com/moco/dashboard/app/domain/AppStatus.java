package com.moco.dashboard.app.domain;

/** 업로드 → 검사 → 레포 커밋 → 빌드·스캔(app-build.yml) → 운영자 승인. docs/operations/container-apps.md */
public enum AppStatus {
    CHECK_FAILED, COMMITTED, BUILDING, BUILD_FAILED, BUILT, APPROVED, REJECTED
}
