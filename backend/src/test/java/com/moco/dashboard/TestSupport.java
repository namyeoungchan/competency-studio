package com.moco.dashboard;

import com.moco.dashboard.render.RenderClient;
import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.render.RenderService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** 테스트용 시계와 가짜 Render. 실제 API는 부르지 않는다. */
@TestConfiguration
public class TestSupport {

    public static class MutableClock extends Clock {
        private Instant now = Instant.parse("2027-01-10T00:00:00Z");

        public void set(Instant t) { now = t; }

        @Override public Instant instant() { return now; }

        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }

        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
    }

    public static class FakeRender implements RenderClient {
        public final List<String> calls = new ArrayList<>();
        public String deploy = "build_in_progress";
        public boolean healthy;
        public RenderException failNext;

        private void maybeFail() {
            if (failNext != null) {
                RenderException e = failNext;
                failNext = null;
                throw e;
            }
        }

        @Override public RenderService createWebService(String name, String plan, Map<String, String> env) {
            maybeFail();
            calls.add("create " + name + " " + plan + " " + env.get("WORKSHOP_ID"));
            return new RenderService("srv-" + name, name, "not_suspended", "https://" + name + ".onrender.com", plan);
        }

        @Override public void redeploy(String id, Map<String, String> env) {
            maybeFail();
            calls.add("redeploy " + id + " key-lines=" + env.get("MOCO_SESSION_PUBLIC_KEY").lines().count());
        }

        @Override public RenderService get(String id) { return new RenderService(id, id, "suspended", null, "free"); }

        @Override public List<RenderService> list() { return List.of(); }

        @Override public String latestDeployStatus(String id) { return deploy; }

        @Override public void suspend(String id) { maybeFail(); calls.add("suspend " + id); }

        @Override public void resume(String id) { maybeFail(); calls.add("resume " + id); }

        @Override public boolean healthy(String url) { return healthy; }
    }

    @Bean
    @Primary
    public MutableClock testClock() {
        return new MutableClock();
    }

    @Bean
    @Primary
    public FakeRender fakeRender() {
        return new FakeRender();
    }
}
