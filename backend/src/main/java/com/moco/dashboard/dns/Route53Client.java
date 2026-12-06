package com.moco.dashboard.dns;

import java.util.List;

/** 대시보드가 쓰는 Route 53 기능. 레코드를 지우는 기능은 일부러 없다(삭제는 DNS 관리자가 한다). 이름은 마지막 점 없이 받는다(예: ws-a.psiassess.co.kr). zone은 호스팅 영역 ID(Z…). */
public interface Route53Client {

    record DnsRecord(String name, String type, long ttl, List<String> values) {
    }

    /** 이 이름에 있는 레코드(모든 유형). */
    List<DnsRecord> records(String zone, String name);

    /** CNAME을 새로 만든다(CREATE). 같은 이름의 레코드가 있으면 Route 53이 거부한다. UPSERT는 쓰지 않는다. */
    void createCname(String zone, String name, String target);

    /** 도메인의 공개 호스팅 영역 ID. IAM에 route53:ListHostedZonesByName이 있어야 한다. */
    java.util.Optional<String> findZone(String domain);
}
