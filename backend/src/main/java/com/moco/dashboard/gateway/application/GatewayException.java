package com.moco.dashboard.gateway.application;

/** 게이트웨이 오류. code는 docs/operations/container-apps.md의 오류 코드다. */
public class GatewayException extends RuntimeException {

    private final int status;
    private final String code;

    public GatewayException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }
}
