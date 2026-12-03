package com.moco.dashboard.workshop.infrastructure;

import com.moco.dashboard.workshop.domain.WorkshopEvent;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkshopEventRepository extends JpaRepository<WorkshopEvent, Long> {

    List<WorkshopEvent> findTop50ByWorkshopIdOrderByAtDescIdDesc(String workshopId);

    List<WorkshopEvent> findTop100ByOrderByAtDescIdDesc();

    Optional<WorkshopEvent> findByIdempotencyKey(String idempotencyKey);
}
