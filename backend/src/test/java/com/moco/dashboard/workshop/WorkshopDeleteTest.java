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
    @DisplayName("삭제: 주소·서버·토큰·참가 코드를 지우고 목록에서 사라짐, ID는 다시 못 씀")
    void deletesEverythingExternal() {
        ready("ws-a");
        codes.issue("ws-a", 3, "ops");
        assertThat(dns.records).containsKey("team-a.psicompass.test");

        workshops.delete("ws-a", "ws-a", "테스트 종료", "ops");

        assertThat(workshops.get("ws-a").getStatus()).isEqualTo(WorkshopStatus.DELETED);
        assertThat(dns.records).isEmpty();
        assertThat(render.calls).contains("remove-domain srv-ws-a team-a.psicompass.test", "delete srv-ws-a");
        assertThat(codeRepo.countByWorkshopId("ws-a")).isZero();
        assertThat(workshops.list()).noneMatch(w -> w.getId().equals("ws-a"));
        assertThat(workshops.events("ws-a").get(0).getResult()).contains("참가 코드 3개");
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
        ready("ws-a");
        render.failNext = new RenderException(500, "boom");
        assertThatThrownBy(() -> workshops.delete("ws-a", "ws-a", null, "ops")).isInstanceOf(RenderException.class);
        assertThat(workshops.get("ws-a").getStatus()).isEqualTo(WorkshopStatus.READY);
    }

    @Test
    @DisplayName("DNS 삭제가 막히면 Render 도메인도 그대로 두고 삭제를 멈춤")
    void dnsDeleteDeniedKeepsEverything() {
        ready("ws-a");
        dns.denyDelete = true;
        assertThatThrownBy(() -> workshops.delete("ws-a", "ws-a", null, "ops")).hasMessageContaining("not authorized");
        assertThat(render.calls).noneMatch(c -> c.startsWith("remove-domain") || c.startsWith("delete"));
        assertThat(dns.records).containsKey("team-a.psicompass.test");
        assertThat(workshops.get("ws-a").getStatus()).isEqualTo(WorkshopStatus.READY);
    }
}
