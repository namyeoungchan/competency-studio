package com.moco.dashboard.github;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class HttpGitHubClient implements GitHubClient {

    private static final ParameterizedTypeReference<Map<String, Object>> OBJ = new ParameterizedTypeReference<>() { };
    private final GitHubProperties props;
    private final RestClient http;

    public HttpGitHubClient(GitHubProperties props) {
        this.props = props;
        this.http = RestClient.builder().baseUrl(props.apiBase())
                .defaultHeader("Authorization", "Bearer " + props.token())
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .build();
    }

    private void require() {
        if (!props.configured()) {
            throw new IllegalStateException("GitHub 연결(GITHUB_TOKEN, GITHUB_REPO)이 설정되지 않음");
        }
    }

    @Override
    public boolean exists(String path) {
        require();
        try {
            http.get().uri("/repos/" + props.repo() + "/contents/{path}?ref={b}", path, props.branch()).retrieve().toBodilessEntity();
            return true;
        } catch (HttpClientErrorException.NotFound e) {
            return false;
        }
    }

    @Override
    @SuppressWarnings("unchecked")
    public String commit(String prefix, Map<String, byte[]> files, String message) {
        require();
        String r = "/repos/" + props.repo();
        Map<String, Object> ref = http.get().uri(r + "/git/ref/heads/{b}", props.branch()).retrieve().body(OBJ);
        String parent = (String) ((Map<String, Object>) ref.get("object")).get("sha");
        Map<String, Object> parentCommit = http.get().uri(r + "/git/commits/{s}", parent).retrieve().body(OBJ);
        String baseTree = (String) ((Map<String, Object>) parentCommit.get("tree")).get("sha");
        List<Map<String, Object>> tree = new ArrayList<>();
        for (var f : files.entrySet()) {
            Map<String, Object> blob = http.post().uri(r + "/git/blobs").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("content", Base64.getEncoder().encodeToString(f.getValue()), "encoding", "base64"))
                    .retrieve().body(OBJ);
            String name = f.getKey();
            boolean exec = name.endsWith("gradlew") || name.endsWith(".sh") || name.startsWith("scripts/");
            tree.add(Map.of("path", prefix + "/" + name, "mode", exec ? "100755" : "100644", "type", "blob", "sha", blob.get("sha")));
        }
        Map<String, Object> newTree = http.post().uri(r + "/git/trees").contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("base_tree", baseTree, "tree", tree)).retrieve().body(OBJ);
        Map<String, Object> commit = http.post().uri(r + "/git/commits").contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("message", message, "tree", newTree.get("sha"), "parents", List.of(parent))).retrieve().body(OBJ);
        String sha = (String) commit.get("sha");
        http.patch().uri(r + "/git/refs/heads/{b}", props.branch()).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("sha", sha, "force", false)).retrieve()
                .onStatus(HttpStatusCode::is4xxClientError, (req, res) -> {
                    throw new IllegalStateException("브랜치가 그새 바뀌었음 — 다시 올려 주세요");
                })
                .toBodilessEntity();
        return sha;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Run buildRun(String commitSha) {
        require();
        Map<String, Object> res = http.get().uri("/repos/" + props.repo() + "/actions/workflows/{w}/runs?head_sha={s}&per_page=1",
                props.buildWorkflow(), commitSha).retrieve().body(OBJ);
        List<Map<String, Object>> runs = (List<Map<String, Object>>) res.getOrDefault("workflow_runs", List.of());
        if (runs.isEmpty()) {
            return null;
        }
        Map<String, Object> run = runs.get(0);
        return new Run(String.valueOf(run.get("status")), run.get("conclusion") == null ? null : String.valueOf(run.get("conclusion")),
                String.valueOf(run.get("html_url")));
    }
}
