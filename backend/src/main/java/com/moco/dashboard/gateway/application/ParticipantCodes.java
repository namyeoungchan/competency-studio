package com.moco.dashboard.gateway.application;

import com.moco.dashboard.gateway.domain.ParticipantCode;
import com.moco.dashboard.gateway.infrastructure.ParticipantCodeRepository;
import com.moco.dashboard.workshop.domain.InvalidStateException;
import com.moco.dashboard.workshop.domain.WorkshopEvent;
import com.moco.dashboard.workshop.infrastructure.WorkshopEventRepository;
import com.moco.dashboard.workshop.infrastructure.WorkshopRepository;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 참가 코드 발급. 순번이 아닌 무작위 코드라서 다른 참가자의 코드를 짐작해 쓰기 어렵다. */
@Service
public class ParticipantCodes {

    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final int MAX_PER_WORKSHOP = 1000;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ParticipantCodeRepository codes;
    private final WorkshopRepository workshops;
    private final WorkshopEventRepository events;
    private final Clock clock;

    public ParticipantCodes(ParticipantCodeRepository codes, WorkshopRepository workshops, WorkshopEventRepository events, Clock clock) {
        this.codes = codes;
        this.workshops = workshops;
        this.events = events;
        this.clock = clock;
    }

    @Transactional
    public List<ParticipantCode> issue(String workshopId, int count, String actor) {
        if (!workshops.existsById(workshopId)) {
            throw new NoSuchElementException("워크숍 " + workshopId + " 없음");
        }
        if (count < 1 || count > 500) {
            throw new IllegalArgumentException("한 번에 1~500개까지 발급");
        }
        if (codes.countByWorkshopId(workshopId) + count > MAX_PER_WORKSHOP) {
            throw new InvalidStateException("워크숍당 참가 코드는 " + MAX_PER_WORKSHOP + "개까지");
        }
        Set<String> existing = new HashSet<>(codes.findByWorkshopIdOrderByIdAsc(workshopId).stream().map(ParticipantCode::getCode).toList());
        List<ParticipantCode> out = new ArrayList<>();
        while (out.size() < count) {
            String code = random();
            if (existing.add(code)) {
                out.add(codes.save(new ParticipantCode(workshopId, code, clock.instant())));
            }
        }
        events.save(new WorkshopEvent(workshopId, clock.instant(), actor, "codes", null, null, null, null, "참가 코드 " + count + "개 발급"));
        return out;
    }

    @Transactional(readOnly = true)
    public List<ParticipantCode> list(String workshopId) {
        return codes.findByWorkshopIdOrderByIdAsc(workshopId);
    }

    /** 입력값을 코드 형식으로 맞춘다. 형식이 아니면 null. */
    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String s = raw.strip().toUpperCase(Locale.ROOT).replace(" ", "");
        if (s.length() == 8 && s.chars().allMatch(c -> ALPHABET.indexOf(c) >= 0)) {
            s = s.substring(0, 4) + "-" + s.substring(4);
        }
        return s.matches("[" + ALPHABET + "]{4}-[" + ALPHABET + "]{4}") ? s : null;
    }

    private static String random() {
        StringBuilder sb = new StringBuilder(9);
        for (int i = 0; i < 8; i++) {
            if (i == 4) {
                sb.append('-');
            }
            sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }
}
