package com.moco.dashboard.gateway.application;

import java.util.List;
import tools.jackson.databind.JsonNode;

/**
 * POST /v1/ai/messages 본문. label은 사용량을 기능별로 나눠 보는 이름이다. cache가 true면 system을 5분 캐시에 올린다:
 * 같은 기능을 여러 참가자가 5분 안에 부르면 두 번째부터 system 입력 요금이 1/20이 된다. system에 참가자 입력을 넣으면
 * 매번 새로 써서 오히려 25% 비싸지므로, 고정 지시만 system에 두고 입력은 messages에 둘 때만 켠다.
 */
public record AskRequest(String system, List<AiClient.Message> messages, Integer maxTokens, String format, JsonNode schema, String label,
                         Boolean cache) {
}
