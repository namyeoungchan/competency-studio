package com.moco.dashboard.dns;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * Route 53 REST API(2013-04-01)를 AWS Signature V4로 직접 부른다. 쓰는 동작이 셋뿐이라 SDK 대신 표준 라이브러리로 한다.
 * 필요한 IAM 권한: route53:ListResourceRecordSets, route53:ChangeResourceRecordSets(CREATE·DELETE만, 해당 호스팅 영역),
 * route53:ListHostedZonesByName(Zone 자동 탐색, 선택).
 */
@Component
public class HttpRoute53Client implements Route53Client {

    private static final String HOST = "route53.amazonaws.com";
    private static final String REGION = "us-east-1";
    private static final DateTimeFormatter AMZ = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final Pattern RRSET = Pattern.compile("<ResourceRecordSet>(.*?)</ResourceRecordSet>", Pattern.DOTALL);

    private final DnsProperties props;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public HttpRoute53Client(DnsProperties props, Clock clock) {
        this.props = props;
        this.clock = clock;
    }

    @Override
    public List<DnsRecord> records(String zone, String name) {
        String fqdn = dot(name);
        String body = send("GET", "/2013-04-01/hostedzone/" + zone + "/rrset", "maxitems=20&name=" + enc(fqdn), "");
        List<DnsRecord> out = new ArrayList<>();
        Matcher m = RRSET.matcher(body);
        while (m.find()) {
            String set = m.group(1);
            String n = tag(set, "Name");
            if (!fqdn.equalsIgnoreCase(n)) {
                continue;
            }
            List<String> values = new ArrayList<>();
            Matcher v = Pattern.compile("<Value>(.*?)</Value>").matcher(set);
            while (v.find()) {
                values.add(v.group(1));
            }
            String ttl = tag(set, "TTL");
            out.add(new DnsRecord(name, tag(set, "Type"), ttl.isEmpty() ? 0 : Long.parseLong(ttl), values));
        }
        return out;
    }

    @Override
    public void createCname(String zone, String name, String target) {
        change(zone, "CREATE", new DnsRecord(name, "CNAME", 300, List.of(target)));
    }

    @Override
    public void delete(String zone, DnsRecord record) {
        change(zone, "DELETE", record);
    }

    @Override
    public java.util.Optional<String> findZone(String domain) {
        String body = send("GET", "/2013-04-01/hostedzonesbyname", "dnsname=" + enc(dot(domain)) + "&maxitems=5", "");
        Matcher m = Pattern.compile("<HostedZone>(.*?)</HostedZone>", Pattern.DOTALL).matcher(body);
        while (m.find()) {
            String z = m.group(1);
            boolean isPrivate = "true".equals(tag(z, "PrivateZone"));
            if (dot(domain).equalsIgnoreCase(tag(z, "Name")) && !isPrivate) {
                return java.util.Optional.of(tag(z, "Id").replace("/hostedzone/", ""));
            }
        }
        return java.util.Optional.empty();
    }

    private void change(String zone, String action, DnsRecord r) {
        StringBuilder values = new StringBuilder();
        for (String v : r.values()) {
            values.append("<ResourceRecord><Value>").append(xml(v)).append("</Value></ResourceRecord>");
        }
        String body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><ChangeResourceRecordSetsRequest xmlns=\"https://route53.amazonaws.com/doc/2013-04-01/\">"
                + "<ChangeBatch><Comment>psi-workshop-dashboard</Comment><Changes><Change><Action>" + action + "</Action><ResourceRecordSet>"
                + "<Name>" + xml(dot(r.name())) + "</Name><Type>" + r.type() + "</Type><TTL>" + r.ttl() + "</TTL><ResourceRecords>" + values
                + "</ResourceRecords></ResourceRecordSet></Change></Changes></ChangeBatch></ChangeResourceRecordSetsRequest>";
        send("POST", "/2013-04-01/hostedzone/" + zone + "/rrset", "", body);
    }

    private String send(String method, String path, String query, String body) {
        if (!props.configured()) {
            throw new DnsException(0, "AWS 키(AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY)가 없음");
        }
        String amz = AMZ.format(clock.instant());
        String day = amz.substring(0, 8);
        String payloadHash = hex(sha256(body.getBytes(StandardCharsets.UTF_8)));
        String canonical = method + "\n" + path + "\n" + query + "\nhost:" + HOST + "\nx-amz-date:" + amz + "\n\nhost;x-amz-date\n" + payloadHash;
        String scope = day + "/" + REGION + "/route53/aws4_request";
        String toSign = "AWS4-HMAC-SHA256\n" + amz + "\n" + scope + "\n" + hex(sha256(canonical.getBytes(StandardCharsets.UTF_8)));
        byte[] key = ("AWS4" + props.awsSecretAccessKey()).getBytes(StandardCharsets.UTF_8);
        for (String part : List.of(day, REGION, "route53", "aws4_request")) {
            key = hmac(key, part);
        }
        String auth = "AWS4-HMAC-SHA256 Credential=" + props.awsAccessKeyId() + "/" + scope + ", SignedHeaders=host;x-amz-date, Signature="
                + hex(hmac(key, toSign));
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create("https://" + HOST + path + (query.isEmpty() ? "" : "?" + query)))
                .timeout(Duration.ofSeconds(20)).header("x-amz-date", amz).header("Authorization", auth);
        req = "POST".equals(method)
                ? req.header("Content-Type", "application/xml").POST(HttpRequest.BodyPublishers.ofString(body))
                : req.GET();
        try {
            HttpResponse<String> res = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 300) {
                String msg = tag(res.body(), "Message");
                throw new DnsException(res.statusCode(), msg.isEmpty() ? "Route 53 응답 " + res.statusCode() : msg);
            }
            return res.body();
        } catch (java.io.IOException e) {
            throw new DnsException(0, "Route 53에 연결하지 못함");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new DnsException(0, "중단됨");
        }
    }

    private static String dot(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        return n.endsWith(".") ? n : n + ".";
    }

    private static String tag(String xml, String name) {
        Matcher m = Pattern.compile("<" + name + ">(.*?)</" + name + ">", Pattern.DOTALL).matcher(xml);
        return m.find() ? m.group(1) : "";
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");
    }

    private static String xml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static byte[] sha256(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] hmac(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(byte[] b) {
        return HexFormat.of().formatHex(b);
    }
}
