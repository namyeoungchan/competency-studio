package com.moco.dashboard.dns;

import java.util.List;

/** 대시보드가 쓰는 Route 53 기능. 이름은 마지막 점 없이 받는다(예: ws-a.psiassess.co.kr). zone은 호스팅 영역 ID(Z…). */
public interface Route53Client {

    record DnsRecord(String name, String type, long ttl, List<String> values) {
    }

    /** 이 이름에 있는 레코드(모든 유형). */
    List<DnsRecord> records(String zone, String name);

    /** CNAME을 새로 만든다(CREATE). 같은 이름의 레코드가 있으면 Route 53이 거부한다. UPSERT는 쓰지 않는다. */
    void createCname(String zone, String name, String target);

    /** 레코드를 지운다. Route 53은 TTL·값이 정확히 같아야 지워 주므로 조회한 레코드를 그대로 넘긴다. */
    void delete(String zone, DnsRecord record);

    /** 도메인의 공개 호스팅 영역 ID. IAM에 route53:ListHostedZonesByName이 있어야 한다. */
    java.util.Optional<String> findZone(String domain);
}
