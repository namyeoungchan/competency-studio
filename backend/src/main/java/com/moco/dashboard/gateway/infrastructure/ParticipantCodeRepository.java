package com.moco.dashboard.gateway.infrastructure;

import com.moco.dashboard.gateway.domain.ParticipantCode;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParticipantCodeRepository extends JpaRepository<ParticipantCode, Long> {

    Optional<ParticipantCode> findByWorkshopIdAndCode(String workshopId, String code);

    List<ParticipantCode> findByWorkshopIdOrderByIdAsc(String workshopId);

    long countByWorkshopId(String workshopId);

    long deleteByWorkshopId(String workshopId);
}
