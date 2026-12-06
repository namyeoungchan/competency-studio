package com.moco.dashboard.workshop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.dns.Route53Client;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopDomains;
import com.moco.dashboard.workshop.application.WorkshopService;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.Workshop;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class WorkshopDomainsTest {

    @Autowired WorkshopService workshops;
    @Autowired WorkshopDomains domains;
    @Autowired TestSupport.FakeRender render;
    @Autowired TestSupport.FakeRoute53 dns;

    private void create(String id) {
        workshops.create(new CreateWorkshop(id, "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
    }

    @Test
    @DisplayName("주소 이름 검사: 형식, 회사 예약어, 다른 워크숍과 중복")
    void validatesNames() {
        create("ws-a");
        create("ws-b");
        assertThatThrownBy(() -> domains.assign("ws-a", "A_B", "ops")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> domains.assign("ws-a", "-ab", "ops")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> domains.assign("ws-a", "www", "ops")).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("쓸 수 없음");
        domains.assign("ws-a", " Samsung-Leader ", "ops");
        assertThat(workshops.get("ws-a").getSubdomain()).isEqualTo("samsung-leader");
        assertThatThrownBy(() -> domains.assign("ws-b", "samsung-leader", "ops")).isInstanceOf(InvalidStateException.class);
    }

    @Test
    @DisplayName("서버를 만들면 Render 커스텀 도메인 + CNAME을 걸고, 인증되면 사용 가능")
    void connectsOnProvisionAndVerifies() {
        create("ws-a");
        domains.assign("ws-a", "samsung-leader", "ops");
        assertThat(render.calls).isEmpty();
        workshops.provision("ws-a", "ops", null);
        Workshop w = workshops.get("ws-a");
        assertThat(w.getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        assertThat(render.calls).contains("add-domain srv-ws-a samsung-leader.psicompass.test");
        assertThat(dns.records.get("samsung-leader.psicompass.test").values()).containsExactly("ws-a.onrender.com");
        assertThat(dns.writes).containsExactly("CREATE samsung-leader.psicompass.test");

        domains.check("ws-a");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        render.domains.put("srv-ws-a samsung-leader.psicompass.test", "verified");
        render.https = false;
        domains.check("ws-a");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        assertThat(workshops.get("ws-a").getDomainNote()).isEqualTo("인증서 발급 중");
        render.https = true;
        domains.check("ws-a");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.VERIFIED);
        assertThat(workshops.events("ws-a")).extracting("result").contains("주소 사용 가능 https://samsung-leader.psicompass.test");
    }

    @Test
    @DisplayName("이 서버를 가리키는 CNAME이 이미 있으면 DNS를 쓰지 않고 인증만 진행 (UPSERT 없음)")
    void reusesOwnRecordWithoutWriting() {
        create("ws-a");
        dns.records.put("team-a.psicompass.test", new Route53Client.DnsRecord("team-a.psicompass.test", "CNAME", 300, List.of("ws-a.onrender.com")));
        workshops.provision("ws-a", "ops", null);
        domains.assign("ws-a", "team-a", "ops");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.PENDING);
        assertThat(dns.writes).isEmpty();
        assertThat(render.calls).contains("add-domain srv-ws-a team-a.psicompass.test");
    }

    @Test
    @DisplayName("같은 이름에 다른 레코드가 있으면 덮어쓰지 않음")
    void neverOverwritesForeignRecords() {
        create("ws-a");
        dns.records.put("intranet.psicompass.test", new Route53Client.DnsRecord("intranet.psicompass.test", "A", 300, List.of("10.0.0.1")));
        workshops.provision("ws-a", "ops", null);
        domains.assign("ws-a", "intranet", "ops");
        assertThat(workshops.get("ws-a").getDomainStatus()).isEqualTo(WorkshopDomains.FAILED);
        assertThat(dns.records.get("intranet.psicompass.test").type()).isEqualTo("A");
        assertThat(render.calls).noneMatch(c -> c.startsWith("add-domain"));
    }

    @Test
    @DisplayName("이름을 바꾸면 Render 도메인만 떼고 이전 CNAME은 남겨 정리 목록에 적음, 진행 중에는 못 바꿈")
    void renameCleansUpAndFreezesWhileLive() {
        create("ws-a");
        workshops.provision("ws-a", "ops", null);
        domains.assign("ws-a", "old-name", "ops");
        domains.assign("ws-a", "new-name", "ops");
        assertThat(dns.records).containsOnlyKeys("old-name.psicompass.test", "new-name.psicompass.test");
        assertThat(dns.writes).noneMatch(x -> x.startsWith("DELETE"));
        assertThat(render.calls).contains("remove-domain srv-ws-a old-name.psicompass.test", "add-domain srv-ws-a new-name.psicompass.test");
        assertThat(domains.openLeftovers()).extracting("name").containsExactly("old-name.psicompass.test");
        domains.assign("ws-a", "", "ops");
        assertThat(dns.records).hasSize(2);
        assertThat(domains.openLeftovers()).hasSize(2);
        assertThat(workshops.get("ws-a").getSubdomain()).isNull();

        render.deploy = "live";
        workshops.tick("ws-a");
        workshops.start("ws-a", "ops", null);
        assertThatThrownBy(() -> domains.assign("ws-a", "late", "ops")).isInstanceOf(InvalidStateException.class);
    }
}
