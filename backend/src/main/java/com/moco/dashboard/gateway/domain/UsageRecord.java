package com.moco.dashboard.gateway.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * AI 호출 한 건의 사용량. 호출 시점의 단가·환율을 같이 저장해 나중에 단가가 바뀌어도 과거 금액이 바뀌지 않게 한다.
 * 프롬프트·응답 원문은 저장하지 않고, 마스킹은 유형별 건수만 남긴다.
 */
@Entity
@Table(name = "usage_records")
public class UsageRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String workshopId;
    private String customer;
    private int workshopDay;
    private String appId;
    private String participantCode;
    private String label;
    private String model;
    private long inputTokens;
    private long outputTokens;
    private long cacheReadTokens;
    private long cacheWriteTokens;
    private BigDecimal usdInput;
    private BigDecimal usdOutput;
    private BigDecimal usdCacheRead;
    private BigDecimal usdCacheWrite;
    private BigDecimal krwPerUsd;
    private BigDecimal costKrw;
    private String masked;
    private String status;
    private Instant at;

    protected UsageRecord() {
    }

    public UsageRecord(String workshopId, String customer, int day, String appId, String participantCode, String label, String model,
                       long[] tokens, BigDecimal[] usdPerMTok, BigDecimal krwPerUsd, BigDecimal costKrw, String masked, String status,
                       Instant at) {
        this.workshopId = workshopId;
        this.customer = customer;
        this.workshopDay = day;
        this.appId = appId;
        this.participantCode = participantCode;
        this.label = label;
        this.model = model;
        this.inputTokens = tokens[0];
        this.outputTokens = tokens[1];
        this.cacheReadTokens = tokens[2];
        this.cacheWriteTokens = tokens[3];
        this.usdInput = usdPerMTok[0];
        this.usdOutput = usdPerMTok[1];
        this.usdCacheRead = usdPerMTok[2];
        this.usdCacheWrite = usdPerMTok[3];
        this.krwPerUsd = krwPerUsd;
        this.costKrw = costKrw;
        this.masked = masked.length() > 200 ? masked.substring(0, 200) : masked;
        this.status = status;
        this.at = at;
    }

    public String getWorkshopId() { return workshopId; }
    public int getDay() { return workshopDay; }
    public String getAppId() { return appId; }
    public String getParticipantCode() { return participantCode; }
    public String getLabel() { return label; }
    public String getModel() { return model; }
    public long getInputTokens() { return inputTokens; }
    public long getOutputTokens() { return outputTokens; }
    public long getCacheReadTokens() { return cacheReadTokens; }
    public long getCacheWriteTokens() { return cacheWriteTokens; }
    public BigDecimal getKrwPerUsd() { return krwPerUsd; }
    public BigDecimal getCostKrw() { return costKrw; }
    public String getMasked() { return masked; }
    public String getStatus() { return status; }
    public Instant getAt() { return at; }
}
