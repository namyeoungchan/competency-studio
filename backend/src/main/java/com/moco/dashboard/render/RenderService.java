package com.moco.dashboard.render;

/** Render 서비스 상태 요약. suspended는 Render 값 그대로("suspended" 또는 "not_suspended"). */
public record RenderService(String id, String name, String suspended, String url, String plan) {

    public boolean isSuspended() {
        return "suspended".equals(suspended);
    }
}
