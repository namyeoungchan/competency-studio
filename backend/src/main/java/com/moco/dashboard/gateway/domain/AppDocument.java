package com.moco.dashboard.gateway.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 앱 저장소 문서. 범위는 워크숍 × 앱 × 참가 코드이고, 문자열은 저장 전에 마스킹한다. */
@Entity
@Table(name = "app_documents")
public class AppDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String workshopId;
    private String appId;
    private String participantCode;
    private String collection;
    private String docId;
    private String doc;
    private Instant updatedAt;

    protected AppDocument() {
    }

    public AppDocument(String workshopId, String appId, String participantCode, String collection, String docId) {
        this.workshopId = workshopId;
        this.appId = appId;
        this.participantCode = participantCode;
        this.collection = collection;
        this.docId = docId;
    }

    public void write(String doc, Instant now) {
        this.doc = doc;
        this.updatedAt = now;
    }

    public String getDocId() { return docId; }
    public String getDoc() { return doc; }
    public Instant getUpdatedAt() { return updatedAt; }
}
