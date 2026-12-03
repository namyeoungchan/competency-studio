package com.moco.dashboard.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 첫 버전의 운영자 계정 1개. 비밀번호는 bcrypt 해시로만 받는다 (원문을 설정에 두지 않음). */
@ConfigurationProperties(prefix = "dashboard.operator")
public record OperatorProperties(String email, String passwordHash) {
}
