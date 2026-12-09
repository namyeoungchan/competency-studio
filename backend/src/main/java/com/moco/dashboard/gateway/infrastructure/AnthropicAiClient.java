package com.moco.dashboard.gateway.infrastructure;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicIoException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.beta.messages.BetaCacheControlEphemeral;
import com.anthropic.models.beta.messages.BetaMessage;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.BetaTextBlock;
import com.anthropic.models.beta.messages.BetaTextBlockParam;
import com.anthropic.models.beta.messages.MessageCountTokensParams;
import com.anthropic.models.beta.messages.MessageCreateParams;
import com.moco.dashboard.gateway.application.AiClient;
import com.moco.dashboard.gateway.application.GatewayProperties;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Anthropic Messages API 호출 (공식 Java SDK). 키는 대시보드 환경 변수 ANTHROPIC_API_KEY로만 받는다.
 * 안전 분류기가 거절하면 서버 쪽 대체 모델로 다시 시도하도록 fallbacks를 켠다. 대체 모델 단가는 응답의 model로 계산한다.
 */
@Component
public class AnthropicAiClient implements AiClient {

    private static final Set<String> FALLBACK_MODELS = Set.of("claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5");

    private final AnthropicClient client;

    public AnthropicAiClient(GatewayProperties props) {
        String key = props.anthropicApiKey();
        this.client = key == null || key.isBlank() ? null : AnthropicOkHttpClient.builder()
                .apiKey(key).timeout(Duration.ofSeconds(120)).maxRetries(2).build();
    }

    @Override
    public boolean configured() {
        return client != null;
    }

    @Override
    public Result create(Request r) {
        MessageCreateParams.Builder b = MessageCreateParams.builder()
                .model(r.model())
                .maxTokens(r.maxTokens())
                .outputConfig(BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.of(r.effort())).build());
        if (r.cacheSystem()) {
            b.systemOfBetaTextBlockParams(List.of(BetaTextBlockParam.builder().text(r.system())
                    .cacheControl(BetaCacheControlEphemeral.builder().build()).build()));
        } else {
            b.system(r.system());
        }
        if (FALLBACK_MODELS.contains(r.model())) {
            b.addBeta("server-side-fallback-2026-07-01").putAdditionalBodyProperty("fallbacks", JsonValue.from("default"));
        }
        for (Message m : r.messages()) {
            if ("assistant".equals(m.role())) {
                b.addAssistantMessage(m.content());
            } else {
                b.addUserMessage(m.content());
            }
        }
        BetaMessage msg = call(() -> client().beta().messages().create(b.build()));
        String text = msg.content().stream().flatMap(c -> c.text().stream()).map(BetaTextBlock::text).collect(Collectors.joining());
        var u = msg.usage();
        return new Result(text, msg.model().asString(), msg.stopReason().map(BetaStopReason::asString).orElse(""),
                u.inputTokens(), u.outputTokens(), u.cacheReadInputTokens().orElse(0L), u.cacheCreationInputTokens().orElse(0L));
    }

    @Override
    public long countTokens(Request r) {
        MessageCountTokensParams.Builder b = MessageCountTokensParams.builder().model(r.model()).system(r.system());
        for (Message m : r.messages()) {
            if ("assistant".equals(m.role())) {
                b.addAssistantMessage(m.content());
            } else {
                b.addUserMessage(m.content());
            }
        }
        return call(() -> client().beta().messages().countTokens(b.build())).inputTokens();
    }

    private AnthropicClient client() {
        if (client == null) {
            throw new AiException(503, "ANTHROPIC_API_KEY가 설정되지 않음");
        }
        return client;
    }

    private static <T> T call(java.util.function.Supplier<T> f) {
        try {
            return f.get();
        } catch (AnthropicServiceException e) {
            throw new AiException(e.statusCode(), "AI 제공자 응답 " + e.statusCode());
        } catch (AnthropicIoException e) {
            throw new AiException(0, "AI 제공자 연결 실패");
        }
    }
}
