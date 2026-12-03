package com.moco.dashboard.app.infrastructure;

import com.moco.dashboard.app.domain.AppStatus;
import com.moco.dashboard.app.domain.AppVersion;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppVersionRepository extends JpaRepository<AppVersion, Long> {

    boolean existsByAppIdAndVersionAndStatusNot(String appId, String version, AppStatus status);

    List<AppVersion> findAllByOrderByUploadedAtDescIdDesc();

    List<AppVersion> findByStatusIn(Collection<AppStatus> statuses);
}
