package com.moco.dashboard.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** 계정별로 15분 안에 5번 실패하면 잠시 막는다. 인스턴스 하나 기준. */
@Component
public class LoginAttempts {

    private static final int MAX = 5;
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttempts(Clock clock) {
        this.clock = clock;
    }

    public boolean blocked(String account) {
        Deque<Instant> q = failures.get(account);
        if (q == null) {
            return false;
        }
        synchronized (q) {
            Instant cutoff = clock.instant().minus(WINDOW);
            while (!q.isEmpty() && q.peekFirst().isBefore(cutoff)) {
                q.pollFirst();
            }
            return q.size() >= MAX;
        }
    }

    public void failed(String account) {
        Deque<Instant> q = failures.computeIfAbsent(account, k -> new ArrayDeque<>());
        synchronized (q) {
            q.addLast(clock.instant());
        }
    }

    public void succeeded(String account) {
        failures.remove(account);
    }
}
