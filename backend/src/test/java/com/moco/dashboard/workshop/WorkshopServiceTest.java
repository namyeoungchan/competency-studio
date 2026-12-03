package com.moco.dashboard.workshop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopService;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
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
class WorkshopServiceTest {

    @Autowired WorkshopService service;
    @Autowired TestSupport.FakeRender render;
    @Autowired TestSupport.MutableClock clock;

    @BeforeEach
    void reset() {
        clock.set(Instant.parse("2027-01-10T00:00:00Z"));
    }

    private void create(String id, boolean auto) {
        service.create(new CreateWorkshop(id, "가람전자", "신임 팀장 워크숍", Instant.parse("2027-01-15T00:00:00Z"),
                Instant.parse("2027-01-16T09:00:00Z"), 20, 400_000, "free", auto), "ops@moco.test");
    }

    @Test
    @DisplayName("등록부터 끄기까지 한 바퀴")
    void fullLifecycle() {
        create("ws-garam-0115", false);
        service.provision("ws-garam-0115", "ops", null);
        assertThat(service.get("ws-garam-0115").getStatus()).isEqualTo(WorkshopStatus.PROVISIONING);
        service.tick("ws-garam-0115");
        assertThat(service.get("ws-garam-0115").getStatus()).as("배포 중에는 그대로").isEqualTo(WorkshopStatus.PROVISIONING);
        render.deploy = "live";
        service.tick("ws-garam-0115");
        assertThat(service.get("ws-garam-0115").getStatus()).isEqualTo(WorkshopStatus.READY);
        service.start("ws-garam-0115", "ops", "k-start-1");
        service.tick("ws-garam-0115");
        assertThat(service.get("ws-garam-0115").getStatus()).as("health 전에는 켜는 중").isEqualTo(WorkshopStatus.STARTING);
        render.healthy = true;
        service.tick("ws-garam-0115");
        assertThat(service.get("ws-garam-0115").getStatus()).isEqualTo(WorkshopStatus.OPEN);
        assertThatThrownBy(() -> service.stop("ws-garam-0115", "ops", " ", null)).isInstanceOf(InvalidStateException.class);
        service.stop("ws-garam-0115", "ops", "진행자 요청", null);
        assertThat(service.get("ws-garam-0115").getStatus()).isEqualTo(WorkshopStatus.CLOSED);
        assertThat(render.calls).containsExactly("create ws-garam-0115 free ws-garam-0115", "suspend srv-ws-garam-0115",
                "resume srv-ws-garam-0115", "suspend srv-ws-garam-0115");
        assertThat(service.events("ws-garam-0115")).extracting("action")
                .containsExactly("stop", "health", "start", "provisioned", "provision", "create");
    }

    @Test
    @DisplayName("같은 Idempotency-Key는 한 번만 처리")
    void sameKeyOnce() {
        create("ws-a", false);
        service.provision("ws-a", "ops", null);
        render.deploy = "live";
        service.tick("ws-a");
        service.start("ws-a", "ops", "same-key");
        service.start("ws-a", "ops", "same-key");
        assertThat(render.calls.stream().filter(c -> c.startsWith("resume"))).hasSize(1);
    }

    @Test
    @DisplayName("허용되지 않은 전환은 거부")
    void rejectsInvalidTransition() {
        create("ws-b", false);
        assertThatThrownBy(() -> service.start("ws-b", "ops", null)).isInstanceOf(InvalidStateException.class);
        assertThatThrownBy(() -> service.stop("ws-b", "ops", "x", null)).isInstanceOf(InvalidStateException.class);
    }

    @Test
    @DisplayName("Render 실패는 상태를 바꾸지 않고 기록")
    void renderFailureKeepsStateAndIsRecorded() {
        create("ws-c", false);
        render.failNext = new RenderException(402, "Payment information is required");
        assertThatThrownBy(() -> service.provision("ws-c", "ops", null)).isInstanceOf(RenderException.class);
        assertThat(service.get("ws-c").getStatus()).isEqualTo(WorkshopStatus.DRAFT);
        assertThat(service.events("ws-c").get(0).getResult()).contains("402");
    }

    @Test
    @DisplayName("자동 일정: 시작 24시간 전 켜고 종료 뒤 끔")
    void autoScheduleStartsAndStops() {
        create("ws-d", true);
        service.provision("ws-d", "ops", null);
        render.deploy = "live";
        service.tick("ws-d");
        clock.set(Instant.parse("2027-01-13T23:00:00Z"));
        service.tick("ws-d");
        assertThat(service.get("ws-d").getStatus()).as("25시간 전").isEqualTo(WorkshopStatus.READY);
        clock.set(Instant.parse("2027-01-14T00:00:00Z"));
        service.tick("ws-d");
        assertThat(service.get("ws-d").getStatus()).isEqualTo(WorkshopStatus.STARTING);
        render.healthy = true;
        service.tick("ws-d");
        clock.set(Instant.parse("2027-01-16T10:01:00Z"));
        service.tick("ws-d");
        assertThat(service.get("ws-d").getStatus()).isEqualTo(WorkshopStatus.CLOSED);
        assertThat(service.events("ws-d").get(0).getActor()).isEqualTo("자동 일정");
    }

    @Test
    @DisplayName("첫 배포 실패 뒤 다시 만들면 같은 서비스를 다시 배포하고, PEM 줄바꿈을 살림")
    void retryAfterFailedFirstDeployRedeploys() {
        create("ws-f", false);
        service.provision("ws-f", "ops", null);
        render.deploy = "update_failed";
        service.tick("ws-f");
        assertThat(service.get("ws-f").getStatus()).isEqualTo(WorkshopStatus.DRAFT);
        service.provision("ws-f", "ops", null);
        assertThat(service.get("ws-f").getStatus()).isEqualTo(WorkshopStatus.PROVISIONING);
        assertThat(render.calls).containsExactly("create ws-f free ws-f", "redeploy srv-ws-f key-lines=3");
    }

    @Test
    @DisplayName("health 시간 초과면 끄고 대기로")
    void healthTimeoutReturnsToReady() {
        create("ws-e", false);
        service.provision("ws-e", "ops", null);
        render.deploy = "live";
        service.tick("ws-e");
        service.start("ws-e", "ops", null);
        clock.set(Instant.parse("2027-01-10T00:06:00Z"));
        service.tick("ws-e");
        assertThat(service.get("ws-e").getStatus()).isEqualTo(WorkshopStatus.READY);
    }
}
