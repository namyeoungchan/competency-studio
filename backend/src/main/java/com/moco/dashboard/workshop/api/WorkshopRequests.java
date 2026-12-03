package com.moco.dashboard.workshop.api;

import com.moco.dashboard.workshop.application.CreateWorkshop;
import com.moco.dashboard.workshop.application.UpdateWorkshop;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

final class WorkshopRequests {

    private WorkshopRequests() {
    }

    record Create(
            @NotBlank @Pattern(regexp = "ws-[a-z0-9-]{3,36}", message = "ws-로 시작하는 영소문자·숫자·하이픈") String id,
            @NotBlank @Size(max = 60) String customer,
            @NotBlank @Size(max = 80) String title,
            @NotNull Instant startAt,
            @NotNull Instant endAt,
            @Min(1) @Max(500) int participantsPlanned,
            @Min(0) @Max(1_000_000_000) long budgetKrw,
            @NotBlank String plan,
            boolean autoSchedule) {

        CreateWorkshop toCommand() {
            return new CreateWorkshop(id, customer.strip(), title.strip(), startAt, endAt, participantsPlanned, budgetKrw, plan, autoSchedule);
        }
    }

    record Update(
            @Size(max = 60) String customer,
            @Size(max = 80) String title,
            Instant startAt,
            Instant endAt,
            @Min(1) @Max(500) Integer participantsPlanned,
            @Min(0) @Max(1_000_000_000) Long budgetKrw,
            String plan,
            Boolean autoSchedule) {

        UpdateWorkshop toCommand() {
            return new UpdateWorkshop(customer, title, startAt, endAt, participantsPlanned, budgetKrw, plan, autoSchedule);
        }
    }

    record Stop(@Size(max = 200) String reason) {
    }
}
