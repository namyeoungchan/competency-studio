package com.moco.dashboard.dns;

import java.util.List;

/** 대시보드가 쓰는 Route 53 기능. 이름은 마지막 점 없이 받는다(예: ws-a.psicompass.com). */
public interface Route53Client {

    record DnsRecord(String name, String type, long ttl, List<String> values) {
    }

    /** 이 이름에 있는 레코드(모든 유형). */
    List<DnsRecord> records(String name);

    void upsertCname(String name, String target);

    /** 레코드를 지운다. Route 53은 TTL·값이 정확히 같아야 지워 주므로 조회한 레코드를 그대로 넘긴다. */
    void delete(DnsRecord record);
}
