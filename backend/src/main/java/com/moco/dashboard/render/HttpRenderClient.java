package com.moco.dashboard.render;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class HttpRenderClient implements RenderClient {

    private static final ParameterizedTypeReference<Map<String, Object>> OBJ = new ParameterizedTypeReference<>() { };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> ARR = new ParameterizedTypeReference<>() { };

    private final RenderProperties props;
    private final RestClient http;
    private final HttpClient probe = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public HttpRenderClient(RenderProperties props) {
        this.props = props;
        this.http = RestClient.builder().baseUrl(props.apiBase())
                .defaultHeader("Authorization", "Bearer " + props.apiKey())
                .defaultHeader("Accept", "application/json")
                .defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {
                    String body = new String(res.getBody().readAllBytes());
                    throw new RenderException(res.getStatusCode().value(), body.length() > 300 ? body.substring(0, 300) : body);
                })
                .build();
    }

    @Override
    public RenderService createWebService(String name, String plan, String rootDir, Map<String, String> env) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("runtime", "docker");
        details.put("plan", plan);
        details.put("region", props.region());
        details.put("numInstances", 1);
        details.put("healthCheckPath", "/healthz");
        details.put("envSpecificDetails", Map.of("dockerfilePath", "./Dockerfile", "dockerContext", "."));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "web_service");
        body.put("name", name);
        body.put("ownerId", props.ownerId());
        body.put("repo", props.appRepo());
        body.put("branch", props.appBranch());
        body.put("autoDeploy", "no");
        body.put("rootDir", rootDir);
        body.put("envVars", env.entrySet().stream().map(e -> Map.of("key", e.getKey(), "value", e.getValue())).toList());
        body.put("serviceDetails", details);
        Map<String, Object> res = http.post().uri("/services").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(OBJ);
        return toService(res.containsKey("service") ? map(res.get("service")) : res);
    }

    @Override
    public void redeploy(String serviceId, String rootDir, Map<String, String> env) {
        // 레포를 옮겼을 때도 이전 서비스가 새 레포에서 빌드하도록 레포·브랜치를 함께 맞춘다.
        http.patch().uri("/services/{id}", serviceId).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("rootDir", rootDir, "repo", props.appRepo(), "branch", props.appBranch())).retrieve().toBodilessEntity();
        http.put().uri("/services/{id}/env-vars", serviceId).contentType(MediaType.APPLICATION_JSON)
                .body(env.entrySet().stream().map(e -> Map.of("key", e.getKey(), "value", e.getValue())).toList())
                .retrieve().toBodilessEntity();
        // 꺼진 서비스에는 배포할 수 없다(400 "cannot deploy suspended service"). 켜서 배포하고, 배포가 끝나면 스케줄러가 다시 끈다.
        if (get(serviceId).isSuspended()) {
            resume(serviceId);
        }
        http.post().uri("/services/{id}/deploys", serviceId).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("clearCache", "do_not_clear")).retrieve().toBodilessEntity();
    }

    @Override
    public RenderService get(String serviceId) {
        return toService(http.get().uri("/services/{id}", serviceId).retrieve().body(OBJ));
    }

    @Override
    public List<RenderService> list() {
        List<RenderService> out = new ArrayList<>();
        for (Map<String, Object> item : http.get().uri("/services?limit=100").retrieve().body(ARR)) {
            out.add(toService(map(item.get("service"))));
        }
        return out;
    }

    @Override
    public String latestDeployStatus(String serviceId) {
        List<Map<String, Object>> res = http.get().uri("/services/{id}/deploys?limit=1", serviceId).retrieve().body(ARR);
        if (res == null || res.isEmpty()) {
            return "none";
        }
        Object status = map(res.get(0).get("deploy")).get("status");
        return status == null ? "unknown" : status.toString();
    }

    @Override
    public void suspend(String serviceId) {
        http.post().uri("/services/{id}/suspend", serviceId).retrieve().toBodilessEntity();
    }

    @Override
    public void resume(String serviceId) {
        http.post().uri("/services/{id}/resume", serviceId).retrieve().toBodilessEntity();
    }

    @Override
    public boolean healthy(String url) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url + "/healthz")).timeout(Duration.ofSeconds(10)).GET().build();
            return probe.send(req, HttpResponse.BodyHandlers.discarding()).statusCode() == 200;
        } catch (java.io.IOException e) {
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    @Override
    public void addCustomDomain(String serviceId, String name) {
        if (findCustomDomain(serviceId, name) != null) {
            return;
        }
        http.post().uri("/services/{id}/custom-domains", serviceId).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("name", name)).retrieve().toBodilessEntity();
    }

    @Override
    public String customDomainStatus(String serviceId, String name) {
        Map<String, Object> d = findCustomDomain(serviceId, name);
        if (d == null) {
            return null;
        }
        String status = text(d, "verificationStatus");
        if (!"verified".equals(status)) {
            try {
                http.post().uri("/services/{id}/custom-domains/{name}/verify", serviceId, name).retrieve().toBodilessEntity();
            } catch (RenderException e) {
                // DNS가 아직 퍼지지 않았으면 실패한다. 다음 확인 때 다시 요청한다.
            }
        }
        return status;
    }

    @Override
    public void removeCustomDomain(String serviceId, String name) {
        if (findCustomDomain(serviceId, name) != null) {
            http.delete().uri("/services/{id}/custom-domains/{name}", serviceId, name).retrieve().toBodilessEntity();
        }
    }

    @Override
    public boolean servesHttps(String host) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://" + host + "/healthz")).timeout(Duration.ofSeconds(10)).GET().build();
            probe.send(req, HttpResponse.BodyHandlers.discarding());
            return true;
        } catch (java.io.IOException e) {
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    @Override
    public void deleteService(String serviceId) {
        try {
            http.delete().uri("/services/{id}", serviceId).retrieve().toBodilessEntity();
        } catch (RenderException e) {
            if (e.status() != 404) {
                throw e;
            }
        }
    }

    private Map<String, Object> findCustomDomain(String serviceId, String name) {
        List<Map<String, Object>> res = http.get().uri("/services/{id}/custom-domains?name={name}&limit=20", serviceId, name).retrieve().body(ARR);
        for (Map<String, Object> item : res == null ? List.<Map<String, Object>>of() : res) {
            Map<String, Object> d = item.containsKey("customDomain") ? map(item.get("customDomain")) : item;
            if (name.equalsIgnoreCase(text(d, "name"))) {
                return d;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object o) {
        return o instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
    }

    private static String text(Map<String, Object> m, String key) {
        Object v = m.get(key);
        return v == null ? null : v.toString();
    }

    private static RenderService toService(Map<String, Object> s) {
        Map<String, Object> d = map(s.get("serviceDetails"));
        return new RenderService(text(s, "id"), text(s, "name"), text(s, "suspended"), text(d, "url"), text(d, "plan"));
    }
}
