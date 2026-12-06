package com.moco.dashboard.gateway.application;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

/** 호출 빈도 제한(슬라이딩 1분)과 워크숍별 동시 AI 호출 수 제한. 대시보드는 인스턴스 하나라서 메모리로 충분하다. */
@Component
public class Throttle {

    private final Map<String, Deque<Long>> windows = new ConcurrentHashMap<>();
    private final Map<String, Semaphore> slots = new ConcurrentHashMap<>();
    private final Clock clock;

    public Throttle(Clock clock) {
        this.clock = clock;
    }

    public boolean allow(String key, int limit, Duration window) {
        long now = clock.millis();
        Deque<Long> q = windows.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() <= now - window.toMillis()) {
                q.pollFirst();
            }
            if (q.size() >= limit) {
                return false;
            }
            q.addLast(now);
            return true;
        }
    }

    /** allow와 같은 창에서 이미 limit에 닿았는지 본다(기록하지 않음). */
    public boolean blocked(String key, int limit, Duration window) {
        Deque<Long> q = windows.get(key);
        if (q == null) {
            return false;
        }
        long now = clock.millis();
        synchronized (q) {
            return q.stream().filter(t -> t > now - window.toMillis()).count() >= limit;
        }
    }

    /** 자리가 날 때까지 최대 wait만큼 기다린다. 못 얻으면 false. 얻었으면 반드시 release. */
    public boolean acquire(String key, int permits, Duration wait) {
        try {
            return slots.computeIfAbsent(key, k -> new Semaphore(permits)).tryAcquire(wait.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    public void release(String key) {
        Semaphore s = slots.get(key);
        if (s != null) {
            s.release();
        }
    }
}
