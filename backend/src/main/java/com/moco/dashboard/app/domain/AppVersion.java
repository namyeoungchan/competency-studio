package com.moco.dashboard.app.domain;

import com.moco.dashboard.workshop.domain.InvalidStateException;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

@Entity
@Table(name = "app_versions")
public class AppVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String appId;
    private String version;
    private String kind;
    @Enumerated(EnumType.STRING)
    private AppStatus status;
    private String uploadedBy;
    private Instant uploadedAt;
    private String sha256;
    private long sizeBytes;
    private int fileCount;
    private String checkReport;
    private String repoPath;
    private String commitSha;
    private String workflowUrl;
    private String reviewedBy;
    private Instant reviewedAt;
    private String reviewNote;
    @Version
    private long versionLock;

    protected AppVersion() {
    }

    public AppVersion(String appId, String version, String kind, String uploadedBy, Instant at, String sha256,
                      long sizeBytes, int fileCount, String checkReport, boolean passed) {
        this.appId = appId;
        this.version = version;
        this.kind = kind;
        this.uploadedBy = uploadedBy;
        this.uploadedAt = at;
        this.sha256 = sha256;
        this.sizeBytes = sizeBytes;
        this.fileCount = fileCount;
        this.checkReport = checkReport;
        this.status = passed ? AppStatus.COMMITTED : AppStatus.CHECK_FAILED;
    }

    public void committed(String repoPath, String commitSha) {
        this.repoPath = repoPath;
        this.commitSha = commitSha;
    }

    public void build(AppStatus to, String workflowUrl) {
        if (status != AppStatus.COMMITTED && status != AppStatus.BUILDING) {
            throw new InvalidStateException("빌드 결과는 커밋·빌드 중인 버전에만 반영");
        }
        this.status = to;
        this.workflowUrl = workflowUrl;
    }

    public void review(boolean approve, String actor, String note, Instant at) {
        if (status != AppStatus.BUILT) {
            throw new InvalidStateException("빌드·스캔을 통과한 버전만 승인·반려할 수 있음 (지금 " + status + ")");
        }
        this.status = approve ? AppStatus.APPROVED : AppStatus.REJECTED;
        this.reviewedBy = actor;
        this.reviewedAt = at;
        this.reviewNote = note;
    }

    public Long getId() { return id; }
    public String getAppId() { return appId; }
    public String getVersion() { return version; }
    public String getKind() { return kind; }
    public AppStatus getStatus() { return status; }
    public String getUploadedBy() { return uploadedBy; }
    public Instant getUploadedAt() { return uploadedAt; }
    public String getSha256() { return sha256; }
    public long getSizeBytes() { return sizeBytes; }
    public int getFileCount() { return fileCount; }
    public String getCheckReport() { return checkReport; }
    public String getRepoPath() { return repoPath; }
    public String getCommitSha() { return commitSha; }
    public String getWorkflowUrl() { return workflowUrl; }
    public String getReviewedBy() { return reviewedBy; }
    public Instant getReviewedAt() { return reviewedAt; }
    public String getReviewNote() { return reviewNote; }
}
