package com.moco.dashboard.workshop.api;

import com.moco.dashboard.workshop.domain.WorkshopEvent;
import java.time.Instant;

public record EventView(long id, String workshopId, Instant at, String actor, String action, String fromStatus,
                        String toStatus, String reason, String result) {

    static EventView of(WorkshopEvent e) {
        return new EventView(e.getId(), e.getWorkshopId(), e.getAt(), e.getActor(), e.getAction(), e.getFromStatus(),
                e.getToStatus(), e.getReason(), e.getResult());
    }
}
