package com.moco.dashboard.config;

import com.moco.dashboard.auth.OperatorProperties;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;

@Configuration
public class SecurityConfig {

    private static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

    /**
     * 게이트웨이(/v1/**): 컨테이너 앱이 서버끼리 부르는 API. 쿠키·세션·CSRF를 쓰지 않고,
     * 게이트웨이 토큰과 참가자 세션 서명은 GatewayService가 요청마다 검증한다.
     */
    @Bean
    @Order(1)
    SecurityFilterChain gatewayChain(HttpSecurity http) throws Exception {
        http.securityMatcher("/v1/**")
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(r -> r.disable())
                .authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .formLogin(f -> f.disable())
                .httpBasic(b -> b.disable())
                .logout(l -> l.disable());
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain chain(HttpSecurity http) throws Exception {
        http.csrf(c -> c.spa())
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/healthz", "/api/auth/login").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                .exceptionHandling(e -> e.authenticationEntryPoint((req, res, ex) -> {
                    res.setStatus(401);
                    res.setContentType("application/json;charset=UTF-8");
                    res.getWriter().write("{\"code\":\"unauthorized\",\"message\":\"로그인이 필요함\"}");
                }))
                .formLogin(f -> f.disable())
                .httpBasic(b -> b.disable())
                .logout(l -> l.logoutUrl("/api/auth/logout").logoutSuccessHandler((req, res, a) -> res.setStatus(204)))
                .headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(CSP)));
        return http.build();
    }

    @Bean
    UserDetailsService operators(OperatorProperties op) {
        if (op.email() == null || op.email().isBlank() || op.passwordHash() == null || !op.passwordHash().startsWith("$2")) {
            throw new IllegalStateException("DASHBOARD_OPERATOR_EMAIL과 bcrypt 해시 DASHBOARD_OPERATOR_PASSWORD_HASH가 필요함");
        }
        return new InMemoryUserDetailsManager(User.withUsername(op.email().strip().toLowerCase(Locale.ROOT))
                .password(op.passwordHash()).roles("OPERATOR").build());
    }

    @Bean
    AuthenticationManager authenticationManager(UserDetailsService users) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(users);
        provider.setPasswordEncoder(new BCryptPasswordEncoder());
        return new ProviderManager(provider);
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }
}
