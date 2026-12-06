package com.moco.dashboard.dns;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DnsLeftoverRepository extends JpaRepository<DnsLeftover, Long> {

    List<DnsLeftover> findByResolvedAtIsNullOrderByIdAsc();

    boolean existsByNameAndResolvedAtIsNull(String name);

    boolean existsByRenderServiceIdAndResolvedAtIsNull(String renderServiceId);
}
