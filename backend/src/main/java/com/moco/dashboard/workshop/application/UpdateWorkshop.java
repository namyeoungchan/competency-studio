package com.moco.dashboard.workshop.application;

import java.time.Instant;

/** null인 항목은 그대로 둔다. 진행 중에는 종료 시각·예산·자동 일정만 바꿀 수 있다. */
public record UpdateWorkshop(String customer, String title, Instant startAt, Instant endAt,
                             Integer participantsPlanned, Long budgetKrw, String plan, Boolean autoSchedule) {
}
