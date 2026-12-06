package com.moco.dashboard.gateway.application;

import java.util.List;
import tools.jackson.databind.JsonNode;

/** POST /v1/ai/messages 본문. label은 사용량을 기능별로 나눠 보는 이름이다. */
public record AskRequest(String system, List<AiClient.Message> messages, Integer maxTokens, String format, JsonNode schema, String label) {
}
