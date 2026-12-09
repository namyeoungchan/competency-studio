package com.moco.dashboard.gateway.application;

import java.util.List;

/** 외부 AI 호출. 여기로 오는 텍스트는 이미 마스킹을 거쳤다. */
public interface AiClient {

    record Message(String role, String content) {
    }

    record Request(String model, String system, List<Message> messages, int maxTokens, String effort, boolean cacheSystem) {
    }

    record Result(String text, String model, String stopReason, long inputTokens, long outputTokens,
                  long cacheReadTokens, long cacheWriteTokens) {
    }

    /** status는 제공자 HTTP 상태(연결 실패는 0). */
    class AiException extends RuntimeException {
        private final int status;

        public AiException(int status, String message) {
            super(message);
            this.status = status;
        }

        public int status() {
            return status;
        }
    }

    boolean configured();

    Result create(Request request);

    long countTokens(Request request);
}
