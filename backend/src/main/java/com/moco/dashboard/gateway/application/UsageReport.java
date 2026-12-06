package com.moco.dashboard.gateway.application;

import com.moco.dashboard.gateway.domain.UsageRecord;
import com.moco.dashboard.gateway.infrastructure.UsageRecordRepository;
import com.moco.dashboard.workshop.domain.Workshop;
import com.moco.dashboard.workshop.infrastructure.WorkshopRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 운영 대시보드의 사용량·요금 집계. 묶음별 합계의 총합은 워크숍 합계와 같다(같은 기록을 한 번씩만 더함). */
@Service
public class UsageReport {

    public record Row(String key, long calls, long inputTokens, long outputTokens, long cacheReadTokens, long cacheWriteTokens,
                      BigDecimal costKrw) {
        Row add(UsageRecord u) {
            return new Row(key, calls + 1, inputTokens + u.getInputTokens(), outputTokens + u.getOutputTokens(),
                    cacheReadTokens + u.getCacheReadTokens(), cacheWriteTokens + u.getCacheWriteTokens(), costKrw.add(u.getCostKrw()));
        }
    }

    public record Summary(String group, long budgetKrw, Row total, List<Row> rows) {
    }

    private static final Map<String, Function<UsageRecord, String>> GROUPS = Map.of(
            "participant", UsageRecord::getParticipantCode,
            "day", u -> u.getDay() + "일차",
            "app", UsageRecord::getAppId,
            "label", UsageRecord::getLabel,
            "model", UsageRecord::getModel);

    private final UsageRecordRepository usage;
    private final WorkshopRepository workshops;

    public UsageReport(UsageRecordRepository usage, WorkshopRepository workshops) {
        this.usage = usage;
        this.workshops = workshops;
    }

    @Transactional(readOnly = true)
    public Summary summary(String workshopId, String group) {
        Workshop w = workshops.findById(workshopId).orElseThrow(() -> new NoSuchElementException("워크숍 " + workshopId + " 없음"));
        Function<UsageRecord, String> key = GROUPS.get(group);
        if (key == null) {
            throw new IllegalArgumentException("group은 " + GROUPS.keySet() + " 중 하나");
        }
        Map<String, Row> rows = new LinkedHashMap<>();
        Row total = empty("합계");
        for (UsageRecord u : usage.findByWorkshopIdOrderByAtAscIdAsc(workshopId)) {
            rows.merge(key.apply(u), empty(key.apply(u)).add(u), (a, b) -> a.add(u));
            total = total.add(u);
        }
        List<Row> list = new ArrayList<>(rows.values());
        list.sort("day".equals(group) ? Comparator.comparing(Row::key) : Comparator.comparing(Row::costKrw).reversed());
        return new Summary(group, w.getBudgetKrw(), total, list);
    }

    private static Row empty(String key) {
        return new Row(key, 0, 0, 0, 0, 0, BigDecimal.ZERO);
    }
}
