package com.moco.dashboard.gateway.api;

import com.moco.dashboard.gateway.application.GatewayException;
import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** 게이트웨이 오류 응답 { code, message }. 내부 예외 내용은 내보내지 않는다. */
@RestControllerAdvice(assignableTypes = GatewayController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class GatewayErrors {

    @ExceptionHandler(GatewayException.class)
    ResponseEntity<Map<String, String>> gateway(GatewayException e) {
        return ResponseEntity.status(e.status()).body(Map.of("code", e.code(), "message", e.getMessage()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Map<String, String>> unreadable(HttpMessageNotReadableException e) {
        return ResponseEntity.badRequest().body(Map.of("code", "invalid_request", "message", "본문 형식 오류"));
    }

    @ExceptionHandler(RuntimeException.class)
    ResponseEntity<Map<String, String>> other(RuntimeException e) {
        org.slf4j.LoggerFactory.getLogger(GatewayErrors.class).warn("gateway error: {}", e.getClass().getSimpleName());
        return ResponseEntity.status(500).body(Map.of("code", "server", "message", "일시적인 오류"));
    }
}
