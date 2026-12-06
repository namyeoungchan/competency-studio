package com.moco.dashboard.skill;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestSupport.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class SkillControllerTest {

    @Autowired MockMvc mvc;

    @Test
    @DisplayName("스킬 묶음은 로그인한 운영자만 받고, zip으로 내려감")
    void downloadNeedsLogin() throws Exception {
        mvc.perform(get("/api/skills/convert-workshop-app.zip")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/skills").with(user("ops@moco.test"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.file").value("convert-workshop-app.zip"));
        mvc.perform(get("/api/skills/convert-workshop-app.zip").with(user("ops@moco.test"))).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"convert-workshop-app.zip\""))
                .andExpect(content().contentType("application/zip"));
    }
}
