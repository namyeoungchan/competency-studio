package com.moco.dashboard.app.api;

import com.moco.dashboard.app.application.AppService;
import com.moco.dashboard.app.domain.AppEvent;
import com.moco.dashboard.app.domain.AppVersion;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/apps")
public class AppController {

    record AppView(long id, String appId, String version, String kind, String status, String uploadedBy, Instant uploadedAt,
                   String sha256, long sizeBytes, int fileCount, String checkReport, String repoPath, String commitSha,
                   String workflowUrl, String reviewedBy, Instant reviewedAt, String reviewNote) {
        static AppView of(AppVersion v) {
            return new AppView(v.getId(), v.getAppId(), v.getVersion(), v.getKind(), v.getStatus().name(), v.getUploadedBy(),
                    v.getUploadedAt(), v.getSha256(), v.getSizeBytes(), v.getFileCount(), v.getCheckReport(), v.getRepoPath(),
                    v.getCommitSha(), v.getWorkflowUrl(), v.getReviewedBy(), v.getReviewedAt(), v.getReviewNote());
        }
    }

    record EventView(long id, Instant at, String actor, String action, String result) {
        static EventView of(AppEvent e) {
            return new EventView(e.getId(), e.getAt(), e.getActor(), e.getAction(), e.getResult());
        }
    }

    record Review(boolean approve, List<Boolean> checklist, @Size(max = 300) String note) {
    }

    private final AppService service;

    public AppController(AppService service) {
        this.service = service;
    }

    @GetMapping
    public List<AppView> list() {
        return service.list().stream().map(AppView::of).toList();
    }

    @GetMapping("/review-items")
    public List<String> reviewItems() {
        return AppService.REVIEW_ITEMS;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AppView upload(@RequestParam("file") MultipartFile file, Principal who) throws IOException {
        if (file.isEmpty() || file.getOriginalFilename() == null || !file.getOriginalFilename().toLowerCase().endsWith(".zip")) {
            throw new IllegalArgumentException("zip 파일을 올려 주세요");
        }
        return AppView.of(service.upload(file.getBytes(), who.getName()));
    }

    @GetMapping("/{id}/events")
    public List<EventView> events(@PathVariable Long id) {
        return service.events(id).stream().map(EventView::of).toList();
    }

    @PostMapping("/{id}/review")
    public AppView review(@PathVariable Long id, @RequestBody Review req, Principal who) {
        return AppView.of(service.review(id, req.approve(), req.checklist(), req.note(), who.getName()));
    }
}
