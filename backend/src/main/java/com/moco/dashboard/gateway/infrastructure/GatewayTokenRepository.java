package com.moco.dashboard.gateway.infrastructure;

import com.moco.dashboard.gateway.domain.GatewayToken;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GatewayTokenRepository extends JpaRepository<GatewayToken, Long> {

    Optional<GatewayToken> findByTokenHashAndRevokedAtIsNull(String tokenHash);

    List<GatewayToken> findByWorkshopIdAndRevokedAtIsNullOrderByIdDesc(String workshopId);
}
