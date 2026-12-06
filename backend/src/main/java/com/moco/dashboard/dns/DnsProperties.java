package com.moco.dashboard.dns;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 워크숍 참가 주소용 DNS(Route 53). 키는 대시보드 환경 변수로만 받고, 이 호스팅 영역의 레코드만 바꿀 수 있는 IAM 사용자 키를 쓴다.
 * reserved는 워크숍 주소로 쓰지 못하는 이름(회사 사이트·메일 등). hostedZoneId는 비워 두면 화면 입력값이나 자동 탐색(DnsZone)을 쓴다.
 */
@ConfigurationProperties(prefix = "dns")
public record DnsProperties(String baseDomain, String hostedZoneId, String awsAccessKeyId, String awsSecretAccessKey, List<String> reserved) {

    public boolean configured() {
        return notBlank(baseDomain) && notBlank(awsAccessKeyId) && notBlank(awsSecretAccessKey);
    }

    public String fqdn(String subdomain) {
        return subdomain + "." + baseDomain;
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
