package com.moco.dashboard.render;

import java.util.List;
import java.util.Map;

/** 대시보드가 쓰는 Render API. 실측 결과는 docs/operations/control-plane.md. */
public interface RenderClient {

    RenderService createWebService(String name, String plan, Map<String, String> env);

    RenderService get(String serviceId);

    List<RenderService> list();

    /** 가장 최근 배포 상태 (live, build_in_progress, build_failed …). */
    String latestDeployStatus(String serviceId);

    void suspend(String serviceId);

    void resume(String serviceId);

    boolean healthy(String url);
}
