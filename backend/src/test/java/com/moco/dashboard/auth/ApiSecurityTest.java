package com.moco.dashboard.auth;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.moco.dashboard.TestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ApiSecurityTest {

    @Autowired MockMvc mvc;

    private static String login(String password) {
        return "{\"email\":\"ops@moco.test\",\"password\":\"" + password + "\"}";
    }

    @Test
    @DisplayName("로그인 없이는 401, health는 열림")
    void unauthenticatedIs401HealthIsOpen() throws Exception {
        mvc.perform(get("/api/workshops")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("unauthorized"));
        mvc.perform(get("/healthz")).andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy", org.hamcrest.Matchers.containsString("frame-ancestors 'none'")));
    }

    @Test
    @DisplayName("CSRF 토큰 없는 변경 요청은 막힘")
    void rejectsMutationWithoutCsrf() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("correct horse")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("로그인하면 세션으로 API를 씀")
    void loginThenUseSession() throws Exception {
        MockHttpSession session = new MockHttpSession();
        mvc.perform(post("/api/auth/login").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(login("correct horse")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value("ops@moco.test"));
        mvc.perform(get("/api/workshops").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/workshops").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"ws-x\",\"customer\":\"c\",\"title\":\"t\",\"startAt\":\"2027-01-15T00:00:00Z\",\"endAt\":\"2027-01-14T00:00:00Z\",\"participantsPlanned\":10,\"budgetKrw\":0,\"plan\":\"free\",\"autoSchedule\":false}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("invalid_request"));
    }

    @Test
    @DisplayName("다섯 번 틀리면 잠시 막힘")
    void rateLimitsAfterFiveFailures() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(login("wrong")))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(login("correct horse")))
                .andExpect(status().isTooManyRequests());
    }
}
