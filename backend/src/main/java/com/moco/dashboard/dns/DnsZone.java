package com.moco.dashboard.dns;

import com.moco.dashboard.settings.Setting;
import com.moco.dashboard.settings.SettingRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 기본 도메인의 Route 53 호스팅 영역 ID를 정한다. 순서: 환경 변수(ROUTE53_HOSTED_ZONE_ID) → 화면에서 저장한 값 → 자동 탐색.
 * 자동 탐색은 IAM에 route53:ListHostedZonesByName이 있을 때만 되고, 찾으면 저장해 다음부터는 묻지 않는다.
 * 실패는 10분 동안 기억해 스케줄러가 1분마다 AWS를 부르지 않게 한다. 저장 값은 기본 도메인별로 두어, 도메인을 바꾸면 이전 Zone을 쓰지 않는다.
 */
@Service
public class DnsZone {

    private static final String KEY_PREFIX = "dns.hosted-zone-id:";
    private static final Pattern ZONE = Pattern.compile("Z[A-Z0-9]{5,32}");
    private static final Duration RETRY = Duration.ofMinutes(10);

    private final DnsProperties props;
    private final Route53Client route53;
    private final SettingRepository settings;
    private final Clock clock;
    private volatile String lastError;
    private volatile Instant failedAt;

    public DnsZone(DnsProperties props, Route53Client route53, SettingRepository settings, Clock clock) {
        this.props = props;
        this.route53 = route53;
        this.settings = settings;
        this.clock = clock;
    }

    @Transactional
    public Optional<String> zoneId() {
        if (!props.configured()) {
            lastError = "AWS 키가 대시보드에 없음 (AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY)";
            return Optional.empty();
        }
        if (notBlank(props.hostedZoneId())) {
            return Optional.of(props.hostedZoneId().strip());
        }
        Optional<String> saved = settings.findById(key()).map(Setting::getValue);
        if (saved.isPresent()) {
            return saved;
        }
        if (failedAt != null && clock.instant().isBefore(failedAt.plus(RETRY))) {
            return Optional.empty();
        }
        try {
            Optional<String> found = route53.findZone(props.baseDomain());
            if (found.isEmpty()) {
                return remember(props.baseDomain() + "의 공개 호스팅 영역을 찾지 못함");
            }
            settings.save(new Setting(key(), found.get(), clock.instant(), "자동 탐색"));
            lastError = null;
            failedAt = null;
            return found;
        } catch (DnsException e) {
            return remember(e.status() == 403
                    ? "IAM 권한이 없어 Zone을 자동으로 찾지 못함 — 정책에 route53:ListHostedZonesByName을 추가하거나 Zone ID를 입력"
                    : "Zone 자동 탐색 실패: " + e.getMessage());
        }
    }

    /** 화면에서 넣은 Zone ID를 확인해 저장한다. 그 영역에 기본 도메인이 있어야 한다. */
    @Transactional
    public void save(String raw, String actor) {
        String id = raw == null ? "" : raw.strip().toUpperCase(java.util.Locale.ROOT).replace("/HOSTEDZONE/", "");
        if (!ZONE.matcher(id).matches()) {
            throw new IllegalArgumentException("Zone ID는 Z로 시작하는 영문 대문자·숫자 (Route 53 → 호스팅 영역 → 호스팅 영역 ID)");
        }
        if (!props.configured()) {
            throw new IllegalStateException("AWS 키가 대시보드에 없음 (AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY)");
        }
        boolean hasDomain = route53.records(id, props.baseDomain()).stream().anyMatch(r -> "NS".equals(r.type()) || "SOA".equals(r.type()));
        if (!hasDomain) {
            throw new IllegalArgumentException("이 Zone에 " + props.baseDomain() + "이 없음 — Zone ID를 확인");
        }
        Setting s = settings.findById(key()).orElseGet(() -> new Setting(key(), id, clock.instant(), actor));
        s.set(id, clock.instant(), actor);
        settings.save(s);
        lastError = null;
        failedAt = null;
    }

    /** 화면 표시용 상태. */
    public Map<String, Object> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        Optional<String> zone = zoneId();
        out.put("ready", zone.isPresent());
        out.put("source", zone.isEmpty() ? null : notBlank(props.hostedZoneId()) ? "env"
                : settings.findById(key()).map(Setting::getUpdatedBy).map(by -> "자동 탐색".equals(by) ? "auto" : "saved").orElse("saved"));
        out.put("error", zone.isPresent() ? null : lastError);
        return out;
    }

    private String key() {
        return KEY_PREFIX + props.baseDomain().toLowerCase(java.util.Locale.ROOT);
    }

    private Optional<String> remember(String error) {
        lastError = error;
        failedAt = clock.instant();
        return Optional.empty();
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
