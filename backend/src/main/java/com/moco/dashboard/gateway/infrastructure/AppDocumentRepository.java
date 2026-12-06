package com.moco.dashboard.gateway.infrastructure;

import com.moco.dashboard.gateway.domain.AppDocument;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppDocumentRepository extends JpaRepository<AppDocument, Long> {

    Optional<AppDocument> findByWorkshopIdAndAppIdAndParticipantCodeAndCollectionAndDocId(
            String workshopId, String appId, String participantCode, String collection, String docId);

    List<AppDocument> findTop100ByWorkshopIdAndAppIdAndParticipantCodeAndCollectionOrderByUpdatedAtDesc(
            String workshopId, String appId, String participantCode, String collection);

    long deleteByWorkshopId(String workshopId);
}
