package com.moco.dashboard.render;

public class RenderException extends RuntimeException {

    private final int status;

    public RenderException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() {
        return status;
    }
}
