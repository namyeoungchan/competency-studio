package com.moco.dashboard.config;

import com.moco.dashboard.render.RenderException;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import java.util.Map;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** 오류 응답은 { code, message }. 코드는 docs/operations/control-plane.md의 대시보드 API와 같다. */
@RestControllerAdvice
public class ApiErrors {

    @ExceptionHandler(InvalidStateException.class)
    ResponseEntity<Map<String, String>> state(InvalidStateException e) {
        return body(HttpStatus.CONFLICT, "invalid_state", e.getMessage());
    }

    @ExceptionHandler(NoSuchElementException.class)
    ResponseEntity<Map<String, String>> missing(NoSuchElementException e) {
        return body(HttpStatus.NOT_FOUND, "not_found", e.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<Map<String, String>> invalid(IllegalArgumentException e) {
        return body(HttpStatus.BAD_REQUEST, "invalid_request", e.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Map<String, String>> validation(MethodArgumentNotValidException e) {
        var f = e.getBindingResult().getFieldError();
        return body(HttpStatus.BAD_REQUEST, "invalid_request", f == null ? "입력 오류" : f.getField() + ": " + f.getDefaultMessage());
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ResponseEntity<Map<String, String>> conflict(ObjectOptimisticLockingFailureException e) {
        return body(HttpStatus.CONFLICT, "invalid_state", "다른 요청이 먼저 바꿨음 — 새로고침 후 다시 시도");
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ResponseEntity<Map<String, String>> tooLarge(Exception e) {
        return body(HttpStatus.PAYLOAD_TOO_LARGE, "too_large", "zip은 50MB 이하");
    }

    @ExceptionHandler(IllegalStateException.class)
    ResponseEntity<Map<String, String>> notReady(IllegalStateException e) {
        return body(HttpStatus.SERVICE_UNAVAILABLE, "not_configured", e.getMessage());
    }

    @ExceptionHandler(org.springframework.web.client.RestClientResponseException.class)
    ResponseEntity<Map<String, String>> upstream(org.springframework.web.client.RestClientResponseException e) {
        return body(HttpStatus.BAD_GATEWAY, "upstream_failed", "외부 API 응답 " + e.getStatusCode().value());
    }

    @ExceptionHandler(com.moco.dashboard.dns.DnsException.class)
    ResponseEntity<Map<String, String>> dns(com.moco.dashboard.dns.DnsException e) {
        return body(HttpStatus.BAD_GATEWAY, "dns_failed", "DNS: " + e.getMessage());
    }

    @ExceptionHandler(RenderException.class)
    ResponseEntity<Map<String, String>> render(RenderException e) {
        String code = e.status() == 402 ? "render_payment_required" : e.status() == 403 ? "render_forbidden" : "render_failed";
        return body(HttpStatus.BAD_GATEWAY, code, "Render 응답 " + e.status() + ": " + e.getMessage());
    }

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("code", code, "message", message == null ? "" : message));
    }
}
