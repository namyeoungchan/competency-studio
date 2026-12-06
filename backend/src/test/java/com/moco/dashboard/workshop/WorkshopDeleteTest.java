package com.moco.dashboard.workshop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.gateway.application.ParticipantCodes;
import com.moco.dashboard.gateway.infrastructure.ParticipantCodeRepository;
import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopDomains;
import com.moco.dashboard.workshop.application.WorkshopService;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import java.time.Instant;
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
class WorkshopDeleteTest {

    @Autowired WorkshopService workshops;
    @Autowired WorkshopDomains domains;
    @Autowired ParticipantCodes codes;
    @Autowired ParticipantCodeRepository codeRepo;
    @Autowired TestSupport.FakeRender render;
    @Autowired TestSupport.FakeRoute53 dns;

    private void ready(String id) {
        workshops.create(new CreateWorkshop(id, "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        domains.assign(id, "team-a", "ops");
        workshops.provision(id, "ops", null);
        render.deploy = "live";
        workshops.tick(id);
    }

    @Test
    @DisplayName("삭제: DNS는 남기고 서버는 꺼 둔 뒤, DNS가 지워지면 서버 삭제. 참가 코드는 지우고 목록에서 사라짐")
    void deletesEverythingExternal() {
        ready("ws-a");
        codes.issue("ws-a", 3, "ops");
        assertThat(dns.records).containsKey("team-a.psicompass.test");

        workshops.delete("ws-a", "ws-a", "테스트 종료", "ops");

        assertThat(workshops.get("ws-a").getStatus()).isEqualTo(WorkshopStatus.DELETED);
        // DNS는 지우지 않고, CNAME이 가리키는 서버는 이름을 지키려고 지우지 않음
        assertThat(dns.records).containsKey("team-a.psicompass.test");
        assertThat(render.calls).contains("remove-domain srv-ws-a team-a.psicompass.test").doesNotContain("delete srv-ws-a");
        assertThat(domains.openLeftovers()).extracting("name").containsExactly("team-a.psicompass.test");
        // DNS 관리자가 레코드를 지우면 다음 확인 때 서버를 지움
        domains.sweepLeftovers();
        assertThat(render.calls).doesNotContain("delete srv-ws-a");
        dns.records.remove("team-a.psicompass.test");
        assertThat(domains.sweepLeftovers()).isEqualTo(1);
        assertThat(render.calls).contains("delete srv-ws-a");
        assertThat(domains.openLeftovers()).isEmpty();
        assertThat(codeRepo.countByWorkshopId("ws-a")).isZero();
        assertThat(workshops.list()).noneMatch(w -> w.getId().equals("ws-a"));
        assertThat(workshops.events("ws-a")).extracting("result").anyMatch(r -> r.toString().contains("참가 코드 3개"));
        assertThatThrownBy(() -> workshops.create(new CreateWorkshop("ws-a", "c", "t", Instant.parse("2027-02-01T00:00:00Z"),
                Instant.parse("2027-02-01T09:00:00Z"), 10, 0, "free", false), "ops")).hasMessageContaining("삭제된 워크숍");
    }

    @Test
    @DisplayName("확인 ID가 다르거나 진행 중이면 삭제하지 않음")
    void guards() {
        ready("ws-a");
        assertThatThrownBy(() -> workshops.delete("ws-a", "ws-b", null, "ops")).isInstanceOf(IllegalArgumentException.class);
        workshops.start("ws-a", "ops", null);
        assertThatThrownBy(() -> workshops.delete("ws-a", "ws-a", null, "ops")).isInstanceOf(InvalidStateException.class);
        assertThat(render.calls).noneMatch(c -> c.startsWith("delete"));
    }

    @Test
    @DisplayName("Render 삭제가 실패하면 상태를 바꾸지 않음")
    void stopsWhenRenderFails() {
        workshops.create(new CreateWorkshop("ws-a", "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        workshops.provision("ws-a", "ops", null);
        render.deploy = "live";
        workshops.tick("ws-a");
        render.failNext = new RenderException(500, "boom");
        assertThatThrownBy(() -> workshops.delete("ws-a", "ws-a", null, "ops")).isInstanceOf(RenderException.class);
        assertThat(workshops.get("ws-a").getStatus()).isEqualTo(WorkshopStatus.READY);
    }

    @Test
    @DisplayName("주소가 없던 워크숍은 서버를 바로 지움")
    void deletesServerWhenNoAddress() {
        workshops.create(new CreateWorkshop("ws-b", "c", "t", Instant.parse("2027-01-15T00:00:00Z"), Instant.parse("2027-01-15T09:00:00Z"),
                10, 0, "free", false), "ops");
        workshops.provision("ws-b", "ops", null);
        render.deploy = "live";
        workshops.tick("ws-b");
        workshops.delete("ws-b", "ws-b", null, "ops");
        assertThat(render.calls).contains("delete srv-ws-b");
    }
}
