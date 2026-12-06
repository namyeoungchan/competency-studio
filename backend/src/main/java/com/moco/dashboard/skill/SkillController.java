package com.moco.dashboard.skill;

import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 운영자용 스킬 내려받기. 빌드 때 레포의 .agents/skills/convert-workshop-app을 묶은 zip을 그대로 준다(로그인 필요). */
@RestController
@RequestMapping("/api/skills")
public class SkillController {

    private static final String ZIP = "skills/convert-workshop-app.zip";

    private byte[] zip() throws IOException {
        ClassPathResource r = new ClassPathResource(ZIP);
        if (!r.exists()) {
            throw new IllegalStateException("스킬 묶음이 이 빌드에 없음");
        }
        try (InputStream in = r.getInputStream()) {
            return in.readAllBytes();
        }
    }

    @GetMapping
    public Map<String, Object> info() throws IOException, NoSuchAlgorithmException {
        byte[] z = zip();
        String sha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(z));
        return Map.of("name", "convert-workshop-app", "file", "convert-workshop-app.zip", "bytes", z.length, "sha256", sha);
    }

    @GetMapping("/convert-workshop-app.zip")
    public ResponseEntity<byte[]> download() throws IOException {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"convert-workshop-app.zip\"")
                .contentType(MediaType.parseMediaType("application/zip"))
                .body(zip());
    }
}
