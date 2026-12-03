package com.moco.dashboard.workshop.application;

import java.time.Instant;

public record CreateWorkshop(String id, String customer, String title, Instant startAt, Instant endAt,
                             int participantsPlanned, long budgetKrw, String plan, boolean autoSchedule) {
}
