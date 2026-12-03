package com.moco.dashboard.render;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class PemTest {

    private static final String BODY = "MCowBQYDK2VwAyEAqkF2Mk2bV6nYgQzS0pXyR3b4t5uFvGhJkLmNoPqRsTu=";
    private static final String STANDARD = "-----BEGIN PUBLIC KEY-----\n" + BODY + "\n-----END PUBLIC KEY-----\n";

    @Test
    @DisplayName("공백·\\n 문자·표준 형식 모두 같은 PEM이 됨")
    void normalizesAnyLayout() {
        assertThat(Pem.publicKey("-----BEGIN PUBLIC KEY----- " + BODY + " -----END PUBLIC KEY-----")).isEqualTo(STANDARD);
        assertThat(Pem.publicKey("-----BEGIN PUBLIC KEY-----\\n" + BODY + "\\n-----END PUBLIC KEY-----")).isEqualTo(STANDARD);
        assertThat(Pem.publicKey(STANDARD)).isEqualTo(STANDARD);
    }

    @Test
    @DisplayName("base64가 아니면 거부")
    void rejectsGarbage() {
        assertThatThrownBy(() -> Pem.publicKey("-----BEGIN PUBLIC KEY----- not*base64 -----END PUBLIC KEY-----"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
