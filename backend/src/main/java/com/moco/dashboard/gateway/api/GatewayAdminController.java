package com.moco.dashboard.gateway.api;

import com.moco.dashboard.gateway.application.ParticipantCodes;
import com.moco.dashboard.gateway.application.UsageReport;
import com.moco.dashboard.gateway.domain.ParticipantCode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 운영자용: 참가 코드 발급·목록과 워크숍별 AI 사용량·요금 (화면·CSV). */
@RestController
@RequestMapping("/api/workshops/{id}")
public class GatewayAdminController {

    private final ParticipantCodes codes;
    private final UsageReport report;

    public GatewayAdminController(ParticipantCodes codes, UsageReport report) {
        this.codes = codes;
        this.report = report;
    }

    public record CodeView(String code, Instant issuedAt, Instant firstSeenAt) {
        static CodeView of(ParticipantCode c) {
            return new CodeView(c.getCode(), c.getIssuedAt(), c.getFirstSeenAt());
        }
    }

    record IssueCodes(@Min(1) @Max(500) int count) {
    }

    @PostMapping("/codes")
    public List<CodeView> issue(@PathVariable String id, @Valid @RequestBody IssueCodes req, Principal who) {
        return codes.issue(id, req.count(), who.getName()).stream().map(CodeView::of).toList();
    }

    @GetMapping("/codes")
    public List<CodeView> list(@PathVariable String id) {
        return codes.list(id).stream().map(CodeView::of).toList();
    }

    @GetMapping("/codes.csv")
    public ResponseEntity<byte[]> codesCsv(@PathVariable String id) {
        StringBuilder csv = new StringBuilder("﻿참가 코드,발급 시각,첫 접속\n");
        for (ParticipantCode c : codes.list(id)) {
            csv.append(c.getCode()).append(',').append(c.getIssuedAt()).append(',')
                    .append(c.getFirstSeenAt() == null ? "" : c.getFirstSeenAt()).append('\n');
        }
        return csv(id + "-codes.csv", csv);
    }

    @GetMapping("/usage")
    public UsageReport.Summary usage(@PathVariable String id, @RequestParam(defaultValue = "participant") String group) {
        return report.summary(id, group);
    }

    @GetMapping("/usage.csv")
    public ResponseEntity<byte[]> usageCsv(@PathVariable String id, @RequestParam(defaultValue = "participant") String group) {
        UsageReport.Summary s = report.summary(id, group);
        StringBuilder csv = new StringBuilder("﻿구분,호출,입력 토큰,출력 토큰,캐시 읽기,캐시 쓰기,요금(원)\n");
        for (UsageReport.Row r : s.rows()) {
            line(csv, r);
        }
        line(csv, s.total());
        return csv(id + "-usage-" + group + ".csv", csv);
    }

    private static void line(StringBuilder csv, UsageReport.Row r) {
        String key = r.key().matches("^[=+\\-@].*") ? "'" + r.key() : r.key();
        csv.append('"').append(key.replace("\"", "\"\"")).append("\",").append(r.calls()).append(',').append(r.inputTokens()).append(',')
                .append(r.outputTokens()).append(',').append(r.cacheReadTokens()).append(',').append(r.cacheWriteTokens()).append(',')
                .append(r.costKrw().setScale(2, RoundingMode.HALF_UP)).append('\n');
    }

    private static ResponseEntity<byte[]> csv(String name, StringBuilder body) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name.replaceAll("[^A-Za-z0-9._-]", "_") + "\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(body.toString().getBytes(StandardCharsets.UTF_8));
    }
}
