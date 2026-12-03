package com.moco.dashboard.workshop.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** 일정 자동화 기준. 실측(resume → 응답 16초)에 여유를 둔 값이 startTimeout이다. */
@ConfigurationProperties(prefix = "workshop")
public record WorkshopProperties(Duration startLead, Duration stopGrace, Duration startTimeout) {
}
