package com.moco.dashboard.gateway.infrastructure;

import com.moco.dashboard.gateway.domain.UsageRecord;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UsageRecordRepository extends JpaRepository<UsageRecord, Long> {

    @Query("select coalesce(sum(u.costKrw), 0) from UsageRecord u where u.workshopId = :workshopId")
    BigDecimal sumCostKrw(@Param("workshopId") String workshopId);

    List<UsageRecord> findByWorkshopIdOrderByAtAscIdAsc(String workshopId);
}
