package com.moco.dashboard.gateway.api;

import com.moco.dashboard.gateway.application.AskRequest;
import com.moco.dashboard.gateway.application.GatewayService;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 컨테이너 앱이 부르는 게이트웨이 API (docs/operations/container-apps.md "게이트웨이 API").
 * 로그인 세션이 아니라 Authorization: Bearer 게이트웨이 토큰과 X-Moco-Session 참가자 세션으로 인증한다(GatewayService).
 */
@RestController
@RequestMapping("/v1")
public class GatewayController {

    private static final String AUTH = "Authorization";
    private static final String SESSION = "X-Moco-Session";

    private final GatewayService gateway;

    public GatewayController(GatewayService gateway) {
        this.gateway = gateway;
    }

    record SessionRequest(String code) {
    }

    @PostMapping("/sessions")
    public Map<String, Object> session(@RequestHeader(value = AUTH, required = false) String auth, @RequestBody SessionRequest req) {
        return gateway.openSession(auth, req.code());
    }

    @PostMapping("/ai/messages")
    public Map<String, Object> messages(@RequestHeader(value = AUTH, required = false) String auth,
                                        @RequestHeader(value = SESSION, required = false) String session, @RequestBody AskRequest req) {
        return gateway.ask(auth, session, req);
    }

    @PostMapping("/ai/count_tokens")
    public Map<String, Object> countTokens(@RequestHeader(value = AUTH, required = false) String auth,
                                           @RequestHeader(value = SESSION, required = false) String session, @RequestBody AskRequest req) {
        return gateway.countTokens(auth, session, req);
    }

    @GetMapping("/data/{collection}/{id}")
    public Map<String, Object> get(@RequestHeader(value = AUTH, required = false) String auth,
                                   @RequestHeader(value = SESSION, required = false) String session,
                                   @PathVariable String collection, @PathVariable String id) {
        return gateway.getDoc(auth, session, collection, id);
    }

    @GetMapping("/data/{collection}")
    public Map<String, Object> list(@RequestHeader(value = AUTH, required = false) String auth,
                                    @RequestHeader(value = SESSION, required = false) String session, @PathVariable String collection) {
        return gateway.listDocs(auth, session, collection);
    }

    @PutMapping("/data/{collection}/{id}")
    public Map<String, Object> put(@RequestHeader(value = AUTH, required = false) String auth,
                                   @RequestHeader(value = SESSION, required = false) String session,
                                   @PathVariable String collection, @PathVariable String id, @RequestBody String body) {
        return gateway.putDoc(auth, session, collection, id, body);
    }

    @DeleteMapping("/data/{collection}/{id}")
    public Map<String, Object> delete(@RequestHeader(value = AUTH, required = false) String auth,
                                      @RequestHeader(value = SESSION, required = false) String session,
                                      @PathVariable String collection, @PathVariable String id) {
        return gateway.deleteDoc(auth, session, collection, id);
    }
}
