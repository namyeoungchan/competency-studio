package com.moco.dashboard.render;

import java.util.Base64;

/**
 * 공개키 PEM을 표준 형식(머리줄·64자 줄바꿈·꼬리줄)으로 다시 만든다.
 * 설정 파일·환경 변수를 거치면서 줄바꿈이 \\n 문자나 공백으로 바뀌어도 같은 키가 되게 한다.
 */
public final class Pem {

    private Pem() {
    }

    public static String publicKey(String raw) {
        String body = raw.replace("-----BEGIN PUBLIC KEY-----", "").replace("-----END PUBLIC KEY-----", "")
                .replace("\\n", "").replaceAll("\\s", "");
        Base64.getDecoder().decode(body);
        StringBuilder out = new StringBuilder("-----BEGIN PUBLIC KEY-----\n");
        for (int i = 0; i < body.length(); i += 64) {
            out.append(body, i, Math.min(body.length(), i + 64)).append('\n');
        }
        return out.append("-----END PUBLIC KEY-----\n").toString();
    }
}
