package com.moco.dashboard.app.infrastructure;

import com.moco.dashboard.app.domain.AppEvent;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppEventRepository extends JpaRepository<AppEvent, Long> {

    List<AppEvent> findTop50ByAppVersionIdOrderByAtDescIdDesc(Long appVersionId);
}
