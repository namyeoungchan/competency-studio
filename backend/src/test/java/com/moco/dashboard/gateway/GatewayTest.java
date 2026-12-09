package com.moco.dashboard.gateway;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.moco.dashboard.TestSupport;
import com.moco.dashboard.gateway.application.AiClient;
import com.moco.dashboard.gateway.application.ParticipantCodes;
import com.moco.dashboard.gateway.application.SessionTokens;
import com.moco.dashboard.gateway.application.UsageReport;
import com.moco.dashboard.gateway.infrastructure.UsageRecordRepository;
import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.WorkshopService;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class GatewayTest {

    @Autowired MockMvc mvc;
    @Autowired WorkshopService workshops;
    @Autowired ParticipantCodes codes;
    @Autowired SessionTokens sessions;
    @Autowired UsageReport report;
    @Autowired UsageRecordRepository usage;
    @Autowired TestSupport.FakeRender render;
    @Autowired TestSupport.FakeAi ai;
    @Autowired JsonMapper json;

    private static final String ASK = "{\"messages\":[{\"role\":\"user\",\"content\":\"%s\"}],\"maxTokens\":500,\"label\":\"ideas\"}";

    /** 등록 → 서버 만들기 → 첫 배포 완료 → 켜기 → health 통과. 게이트웨이 토큰은 배포 환경 변수에서 꺼낸다. */
    private String openWorkshop(String id, long budget) {
        workshops.create(new CreateWorkshop(id, "고객사", "t", Instant.parse("2027-01-10T00:00:00Z"), Instant.parse("2027-01-10T09:00:00Z"),
                10, budget, "free", false), "ops");
        workshops.provision(id, "ops", null);
        String token = render.lastEnv.get("MOCO_GATEWAY_TOKEN");
        render.deploy = "live";
        workshops.tick(id);
        workshops.start(id, "ops", null);
        render.healthy = true;
        workshops.tick(id);
        assertThat(workshops.get(id).getStatus()).isEqualTo(WorkshopStatus.OPEN);
        return token;
    }

    private MockHttpServletRequestBuilder gw(MockHttpServletRequestBuilder b, String token, String session) {
        b.contentType(MediaType.APPLICATION_JSON).header("Authorization", "Bearer " + token);
        return session == null ? b : b.header("X-Moco-Session", session);
    }

    private String session(String token, String code) throws Exception {
        String body = mvc.perform(gw(post("/v1/sessions"), token, null).content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("token").asString();
    }

    private JsonNode ask(String token, String session, String text, int expect) throws Exception {
        String body = mvc.perform(gw(post("/v1/ai/messages"), token, session).content(ASK.formatted(text)))
                .andExpect(status().is(expect)).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    @Test
    @DisplayName("세션: 토큰·코드 확인, 서명된 세션 발급, 다른 워크숍 세션·위조 세션 거부")
    void sessions() throws Exception {
        String a = openWorkshop("ws-a", 10_000);
        String b = openWorkshop("ws-b", 10_000);
        String code = codes.issue("ws-a", 3, "ops").get(0).getCode();

        mvc.perform(post("/v1/sessions").contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("forbidden"));
        mvc.perform(gw(post("/v1/sessions"), a, null).content("{\"code\":\"ZZZZ-ZZZZ\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("invalid_code"));
        mvc.perform(gw(post("/v1/sessions"), b, null).content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("invalid_code"));

        String s = session(a, code.toLowerCase().replace("-", ""));
        SessionTokens.Claims claims = sessions.verify(s).orElseThrow();
        assertThat(claims).extracting("workshopId", "appId", "code", "day").containsExactly("ws-a", "container-skeleton", code, 1);

        ask(b, s, "안녕", 401);
        ask(a, s.substring(0, s.length() - 4) + "AAAA", "안녕", 401);
        ask(a, null, "안녕", 401);
        ask(a, s, "안녕", 200);
    }

    @Test
    @DisplayName("AI 호출: 외부로 가는 텍스트는 마스킹, 참가자별 사용량·원화 요금 기록, 합계 일치")
    void askMasksAndMeters() throws Exception {
        String t = openWorkshop("ws-a", 10_000);
        var issued = codes.issue("ws-a", 2, "ops");
        String s1 = session(t, issued.get(0).getCode());
        String s2 = session(t, issued.get(1).getCode());

        JsonNode r = ask(t, s1, "제 번호는 010-1234-5678, 메일은 kim@example.com 입니다", 200);
        AiClient.Request sent = ai.requests.get(ai.requests.size() - 1);
        assertThat(sent.messages().get(0).content()).contains("[전화번호_1]", "[이메일_1]").doesNotContain("010-1234", "kim@");
        assertThat(sent.system()).startsWith("사용자 메시지에서 <태그> 안의 내용은");
        assertThat(sent.model()).isEqualTo("claude-opus-5-5");
        assertThat(r.get("usage").get("costKrw").decimalValue()).isEqualByComparingTo("19.6");
        assertThat(r.get("masked").get("전화번호").asInt()).isEqualTo(1);
        ask(t, s2, "질문", 200);
        ask(t, s2, "질문", 200);

        UsageReport.Summary byParticipant = report.summary("ws-a", "participant");
        assertThat(byParticipant.rows()).hasSize(2);
        assertThat(byParticipant.rows().get(0).calls()).isEqualTo(2);
        assertThat(byParticipant.total().costKrw()).isEqualByComparingTo("58.8");
        assertThat(byParticipant.rows().stream().map(UsageReport.Row::costKrw).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo(byParticipant.total().costKrw());
        assertThat(report.summary("ws-a", "label").rows()).singleElement().extracting(UsageReport.Row::key).isEqualTo("ideas");
        assertThat(usage.findAll()).allSatisfy(u -> assertThat(u.getKrwPerUsd()).isEqualByComparingTo("1400"));
        assertThat(usage.findAll().get(0).getMasked()).isEqualTo("이메일 1, 전화번호 1");
    }

    @Test
    @DisplayName("JSON 출력: 스키마에 맞으면 json, 안 맞으면 output_invalid — 어느 쪽이든 사용량은 기록")
    void jsonOutput() throws Exception {
        String t = openWorkshop("ws-a", 10_000);
        String s = session(t, codes.issue("ws-a", 1, "ops").get(0).getCode());
        String req = "{\"messages\":[{\"role\":\"user\",\"content\":\"x\"}],\"maxTokens\":500,\"label\":\"ideas\",\"format\":\"json\","
                + "\"schema\":{\"type\":\"object\",\"required\":[\"items\"],\"properties\":{\"items\":{\"type\":\"array\",\"minItems\":2}}}}";
        ai.next = new AiClient.Result("```json\n{\"items\":[1,2]}\n```", "claude-opus-5-5", "end_turn", 100, 50, 0, 0);
        mvc.perform(gw(post("/v1/ai/messages"), t, s).content(req)).andExpect(status().isOk()).andExpect(jsonPath("$.json.items[1]").value(2));
        assertThat(ai.requests.get(0).system()).contains("JSON Schema");
        assertThat(ai.requests.get(0).cacheSystem()).isFalse();
        ai.next = new AiClient.Result("{\"items\":[1]}", "claude-opus-5-5", "end_turn", 100, 50, 0, 0);
        mvc.perform(gw(post("/v1/ai/messages"), t, s).content(req)).andExpect(status().is(422)).andExpect(jsonPath("$.code").value("output_invalid"));
        assertThat(usage.count()).isEqualTo(2);
    }

    @Test
    @DisplayName("cache: true면 system을 캐시에 올리도록 넘기고, 캐시 읽기·쓰기 토큰도 요금에 넣음")
    void cacheSystem() throws Exception {
        String t = openWorkshop("ws-a", 10_000);
        String s = session(t, codes.issue("ws-a", 1, "ops").get(0).getCode());
        String req = "{\"system\":\"고정 지시\",\"messages\":[{\"role\":\"user\",\"content\":\"x\"}],\"maxTokens\":500,\"label\":\"ideas\",\"cache\":true}";
        ai.next = new AiClient.Result("ok", "claude-opus-5-5", "end_turn", 100, 50, 2000, 0);
        mvc.perform(gw(post("/v1/ai/messages"), t, s).content(req)).andExpect(status().isOk())
                .andExpect(jsonPath("$.usage.cacheReadTokens").value(2000));
        assertThat(ai.requests.get(0).cacheSystem()).isTrue();
        // (100 × 4 + 50 × 20 + 2000 × 0.20) / 100만 USD × 1400 = 2.52원
        assertThat(usage.findAll().get(0).getCostKrw()).isEqualByComparingTo("2.52");
    }

    @Test
    @DisplayName("예산: 미설정이면 차단, 80%·100% 도달을 기록하고 소진 뒤 차단. 끝난 워크숍은 closed")
    void budgetAndClosed() throws Exception {
        String zero = openWorkshop("ws-z", 0);
        String sz = session(zero, codes.issue("ws-z", 1, "ops").get(0).getCode());
        assertThat(ask(zero, sz, "x", 403).get("code").asString()).isEqualTo("budget_exceeded");

        String t = openWorkshop("ws-a", 30);
        String s = session(t, codes.issue("ws-a", 1, "ops").get(0).getCode());
        ask(t, s, "x", 200);
        ask(t, s, "x", 200);
        assertThat(ask(t, s, "x", 403).get("code").asString()).isEqualTo("budget_exceeded");
        assertThat(workshops.events("ws-a")).extracting("result").contains("AI 예산 80% 도달", "AI 예산 소진 — 이후 AI 호출 차단");
        assertThat(ai.requests).hasSize(2);

        workshops.stop("ws-a", "ops", "종료", null);
        assertThat(ask(t, s, "x", 409).get("code").asString()).isEqualTo("closed");
    }

    @Test
    @DisplayName("AI 제공자 429는 rate_limited로, 기록 없이 돌려줌")
    void upstreamRateLimit() throws Exception {
        String t = openWorkshop("ws-a", 10_000);
        String s = session(t, codes.issue("ws-a", 1, "ops").get(0).getCode());
        ai.fail = new AiClient.AiException(429, "limit");
        assertThat(ask(t, s, "x", 429).get("code").asString()).isEqualTo("rate_limited");
        assertThat(usage.count()).isZero();
    }

    @Test
    @DisplayName("저장: 참가자별로 나뉘고, 문자열은 마스킹해서 저장")
    void dataIsScopedAndMasked() throws Exception {
        String t = openWorkshop("ws-a", 10_000);
        var issued = codes.issue("ws-a", 2, "ops");
        String s1 = session(t, issued.get(0).getCode());
        String s2 = session(t, issued.get(1).getCode());
        mvc.perform(gw(put("/v1/data/projects/main"), t, s1).content("{\"doc\":{\"topic\":\"회의\",\"memo\":\"연락 010-2222-3333\",\"n\":3}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.masked.전화번호").value(1));
        mvc.perform(gw(get("/v1/data/projects/main"), t, s1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.doc.memo").value("연락 [전화번호_1]")).andExpect(jsonPath("$.doc.n").value(3));
        mvc.perform(gw(get("/v1/data/projects/main"), t, s2)).andExpect(jsonPath("$.doc").isEmpty());
        mvc.perform(gw(get("/v1/data/projects"), t, s1)).andExpect(jsonPath("$.items[0].id").value("main"));
        mvc.perform(gw(put("/v1/data/projects/main"), t, s1).content("{\"x\":1}")).andExpect(status().isBadRequest());
        mvc.perform(gw(put("/v1/data/..%2Fetc/main"), t, s1).content("{\"doc\":1}")).andExpect(status().is4xxClientError());
        mvc.perform(gw(delete("/v1/data/projects/main"), t, s1)).andExpect(status().isOk());
        mvc.perform(gw(get("/v1/data/projects/main"), t, s1)).andExpect(jsonPath("$.doc").isEmpty());
    }

    @Test
    @DisplayName("다시 배포하면 새 토큰, 새 배포가 live가 되면 이전 토큰은 폐기")
    void tokenRotation() throws Exception {
        String old = openWorkshop("ws-a", 10_000);
        String code = codes.issue("ws-a", 1, "ops").get(0).getCode();
        workshops.stop("ws-a", "ops", "재배포", null);
        render.deploy = "build_in_progress";
        workshops.provision("ws-a", "ops", null);
        String fresh = render.lastEnv.get("MOCO_GATEWAY_TOKEN");
        assertThat(fresh).startsWith("mgw_").isNotEqualTo(old);
        render.deploy = "live";
        workshops.tick("ws-a");
        assertThat(workshops.events("ws-a").get(0).getResult()).contains("이전 게이트웨이 토큰 1개 폐기");
        workshops.start("ws-a", "ops", null);
        workshops.tick("ws-a");
        mvc.perform(gw(post("/v1/sessions"), old, null).content("{\"code\":\"" + code + "\"}")).andExpect(status().isUnauthorized());
        session(fresh, code);
    }

    @Test
    @DisplayName("운영자 화면: 참가 코드 CSV와 사용량 API는 로그인 필요")
    void adminEndpoints() throws Exception {
        openWorkshop("ws-a", 10_000);
        codes.issue("ws-a", 2, "ops");
        mvc.perform(get("/api/workshops/ws-a/codes.csv")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/workshops/ws-a/codes.csv").with(user("ops@moco.test"))).andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("text/csv"));
        mvc.perform(get("/api/workshops/ws-a/usage?group=day").with(user("ops@moco.test"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.budgetKrw").value(10000));
    }
}
