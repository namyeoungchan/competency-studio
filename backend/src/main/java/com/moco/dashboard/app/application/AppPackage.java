package com.moco.dashboard.app.application;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 업로드한 zip을 메모리에서만 연다. 디스크에 풀지 않고, 실행하지 않는다.
 * 경로 탈출·압축 폭탄·크기 초과를 막고, 폴더 하나로 감싼 zip은 그 폴더를 걷어낸다.
 * 심볼릭 링크는 일반 파일(링크 대상 문자열)로 커밋되므로 따라가지 않는다.
 */
public final class AppPackage {

    public static final long MAX_TOTAL = 50L * 1024 * 1024;
    public static final long MAX_FILE = 10L * 1024 * 1024;
    public static final int MAX_FILES = 5000;
    private static final Pattern SAFE_PATH = Pattern.compile("[A-Za-z0-9._@+\\-/ ]{1,200}");

    private final Map<String, byte[]> files;

    private AppPackage(Map<String, byte[]> files) {
        this.files = files;
    }

    public Map<String, byte[]> files() {
        return files;
    }

    public long totalBytes() {
        return files.values().stream().mapToLong(b -> b.length).sum();
    }

    public static AppPackage read(byte[] zip) {
        Map<String, byte[]> out = new LinkedHashMap<>();
        long total = 0;
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            for (ZipEntry e; (e = in.getNextEntry()) != null; ) {
                String name = e.getName();
                if (e.isDirectory() || name.contains("__MACOSX/") || name.endsWith(".DS_Store")) {
                    continue;
                }
                if (name.startsWith("/") || name.contains("\\") || name.contains("..") || !SAFE_PATH.matcher(name).matches()) {
                    throw new IllegalArgumentException("zip 안의 경로가 안전하지 않음: " + name);
                }
                if (out.size() >= MAX_FILES) {
                    throw new IllegalArgumentException("파일이 " + MAX_FILES + "개를 넘음");
                }
                byte[] data = readLimited(in, MAX_FILE, name);
                total += data.length;
                if (total > MAX_TOTAL) {
                    throw new IllegalArgumentException("압축 해제 후 50MB를 넘음");
                }
                out.put(name, data);
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("zip을 읽을 수 없음: " + e.getMessage());
        }
        if (out.isEmpty()) {
            throw new IllegalArgumentException("zip이 비어 있음");
        }
        if (zip.length > 0 && total / Math.max(1, zip.length) > 200) {
            throw new IllegalArgumentException("압축률이 비정상적으로 높음 (압축 폭탄 의심)");
        }
        return new AppPackage(stripWrapper(out));
    }

    private static byte[] readLimited(InputStream in, long max, String name) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        long n = 0;
        for (int r; (r = in.read(chunk)) > 0; ) {
            n += r;
            if (n > max) {
                throw new IllegalArgumentException(name + ": 파일 하나가 10MB를 넘음");
            }
            buf.write(chunk, 0, r);
        }
        return buf.toByteArray();
    }

    private static Map<String, byte[]> stripWrapper(Map<String, byte[]> in) {
        if (in.containsKey("moco.json")) {
            return in;
        }
        List<String> tops = new ArrayList<>(in.keySet().stream().map(k -> k.contains("/") ? k.substring(0, k.indexOf('/') + 1) : "").distinct().toList());
        if (tops.size() != 1 || tops.get(0).isEmpty()) {
            return in;
        }
        String top = tops.get(0);
        Map<String, byte[]> out = new LinkedHashMap<>();
        in.forEach((k, v) -> out.put(k.substring(top.length()), v));
        return out;
    }
}
