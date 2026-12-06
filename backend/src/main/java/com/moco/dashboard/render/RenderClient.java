package com.moco.dashboard.render;

import java.util.List;
import java.util.Map;

/** 대시보드가 쓰는 Render API. 실측 결과는 docs/operations/control-plane.md. */
public interface RenderClient {

    RenderService createWebService(String name, String plan, String rootDir, Map<String, String> env);

    /** 이미 있는 서비스의 환경 변수를 바꾸고 다시 배포한다 (첫 배포 실패 뒤 다시 만들 때). */
    void redeploy(String serviceId, String rootDir, Map<String, String> env);

    RenderService get(String serviceId);

    List<RenderService> list();

    /** 가장 최근 배포 상태 (live, build_in_progress, build_failed …). */
    String latestDeployStatus(String serviceId);

    void suspend(String serviceId);

    void resume(String serviceId);

    boolean healthy(String url);

    /** 서비스에 커스텀 도메인을 붙인다. 이미 붙어 있으면 그대로 둔다. */
    void addCustomDomain(String serviceId, String name);

    /** 커스텀 도메인 인증 상태 ("verified", "unverified"). 없으면 null. 인증이 안 됐으면 다시 확인을 요청한다. */
    String customDomainStatus(String serviceId, String name);

    /** 커스텀 도메인을 뗀다. 없으면 아무것도 하지 않는다. */
    void removeCustomDomain(String serviceId, String name);

    /** 이 이름으로 HTTPS 연결이 되는지(인증서가 발급됐는지). 응답 코드는 따지지 않는다(꺼진 서버도 Render가 응답). */
    boolean servesHttps(String host);

    /** 서비스를 지운다. 이미 없으면 아무것도 하지 않는다. */
    void deleteService(String serviceId);
}
