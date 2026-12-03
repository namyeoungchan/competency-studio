package com.moco.dashboard.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    record Login(@NotBlank @Size(max = 120) String email, @NotBlank @Size(max = 200) String password) {
    }

    private final AuthenticationManager auth;
    private final SecurityContextRepository contexts;
    private final LoginAttempts attempts;

    public AuthController(AuthenticationManager auth, SecurityContextRepository contexts, LoginAttempts attempts) {
        this.auth = auth;
        this.contexts = contexts;
        this.attempts = attempts;
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, String>> login(@Valid @RequestBody Login req, HttpServletRequest request,
                                                     HttpServletResponse response) {
        String account = req.email().strip().toLowerCase(Locale.ROOT);
        if (attempts.blocked(account)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("code", "rate_limited", "message", "로그인 시도가 많음 — 15분 뒤 다시 시도"));
        }
        try {
            var result = auth.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(account, req.password()));
            attempts.succeeded(account);
            if (request.getSession(false) != null) {
                request.changeSessionId();
            }
            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(result);
            SecurityContextHolder.setContext(context);
            contexts.saveContext(context, request, response);
            return ResponseEntity.ok(Map.of("email", result.getName()));
        } catch (AuthenticationException e) {
            attempts.failed(account);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("code", "unauthorized", "message", "이메일 또는 비밀번호가 맞지 않음"));
        }
    }

    @GetMapping("/me")
    public Map<String, String> me(Principal who) {
        return Map.of("email", who.getName());
    }
}
