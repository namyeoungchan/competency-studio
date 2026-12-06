package com.moco.dashboard.workshop.infrastructure;

import com.moco.dashboard.workshop.domain.Workshop;
import com.moco.dashboard.workshop.domain.WorkshopStatus;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkshopRepository extends JpaRepository<Workshop, String> {

    List<Workshop> findByStatusNotOrderByStartAtDesc(WorkshopStatus status);

    List<Workshop> findByStatusIn(Collection<WorkshopStatus> statuses);

    List<Workshop> findByDomainStatus(String domainStatus);

    boolean existsBySubdomainAndIdNot(String subdomain, String id);
}
