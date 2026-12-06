package com.moco.dashboard.workshop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.dns.DnsZone;
import com.moco.dashboard.dns.Route53Client;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopDomains;
import com.moco.dashboard.workshop.application.WorkshopService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

/** Zone ID를 환경 변수로 주지 않은 경우: 자동 탐색 → 안 되면 화면 입력 → DNS를 기다리던 주소 자동 재연결. */
@SpringBootTest(properties = "dns.hosted-zone-id=")
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class DnsZoneTest {

    @Autowired WorkshopService workshops;
    @Autowired WorkshopDomains domains;
    @Autowired DnsZone zone;
    @Autowired TestSupport.FakeRoute53 dns;
    @Autowired TestSupport.MutableClock clock;

    private void provisioned(String id, String name) {
        workshops.create(new CreateWorkshop(id, "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        domains.assign(id, name, "ops");
        workshops.provision(id, "ops", null);
    }

    @Test
    @DisplayName("IAM에 조회 권한이 있으면 Zone을 찾아 저장하고 그걸로 연결")
    void discoversZone() {
        dns.discoverable = "ZAUTO123";
        provisioned("ws-a", "team-a");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        assertThat(dns.zonesUsed).containsOnly("ZAUTO123");
        assertThat(zone.status()).containsEntry("ready", true).containsEntry("source", "auto");
    }

    @Test
    @DisplayName("권한이 없으면 'DNS 준비 안 됨'으로 두고, 화면에서 Zone ID를 넣으면 바로 다시 연결")
    void manualZoneThenRetry() {
        provisioned("ws-a", "team-a");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.FAILED);
        assertThat(workshops.get("ws-a").getDomainNote()).startsWith(WorkshopDomains.NO_DNS).contains("ListHostedZonesByName");
        assertThat(zone.status().get("error").toString()).contains("IAM");

        assertThatThrownBy(() -> zone.save("hello", "ops")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> zone.save("ZWRONG1", "ops")).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("없음");
        dns.records.put("psicompass.test", new Route53Client.DnsRecord("psicompass.test", "NS", 172800, List.of("ns-1.awsdns-1.org.")));
        zone.save(" zmanual1 ", "ops");
        assertThat(zone.status()).containsEntry("ready", true).containsEntry("source", "saved");

        assertThat(domains.retryWaiting("ops")).isEqualTo(1);
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        assertThat(dns.records.get("team-a.psicompass.test").values()).containsExactly("ws-a.onrender.com");
    }

    @Autowired com.moco.dashboard.settings.SettingRepository settings;

    @Test
    @DisplayName("다른 도메인용으로 저장된 Zone은 쓰지 않음 (기본 도메인을 바꾼 경우)")
    void savedZoneIsPerDomain() {
        settings.save(new com.moco.dashboard.settings.Setting("dns.hosted-zone-id:psicompass.com", "ZOLDCOM1", clock.instant(), "자동 탐색"));
        dns.discoverable = "ZNEWKR1";
        assertThat(zone.zoneId()).contains("ZNEWKR1");
    }

    @Test
    @DisplayName("자동 탐색 실패는 10분 동안 기억해서 매분 AWS를 부르지 않음")
    void backsOffAfterFailure() {
        assertThat(zone.zoneId()).isEmpty();
        dns.discoverable = "ZLATER1";
        assertThat(zone.zoneId()).isEmpty();
        clock.set(clock.instant().plusSeconds(601));
        assertThat(zone.zoneId()).contains("ZLATER1");
    }
}
