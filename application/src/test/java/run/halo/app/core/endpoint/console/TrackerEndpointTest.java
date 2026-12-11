package run.halo.app.core.endpoint.console;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;
import run.halo.app.event.post.UpvotedEvent;
import run.halo.app.event.post.VisitedEvent;

/** Tests for {@link TrackerEndpoint}. */
class TrackerEndpointTest {

    ApplicationEventPublisher eventPublisher;
    WebTestClient webClient;

    @BeforeEach
    void setUp() {
        eventPublisher = org.mockito.Mockito.mock(ApplicationEventPublisher.class);
        var endpoint = new TrackerEndpoint(eventPublisher, new VisitDeduplicationService());
        webClient = WebTestClient.bindToRouterFunction(endpoint.endpoint()).build();
    }

    @Test
    void shouldCountFirstVisitAndIssueCookie() {
        webClient
                .post()
                .uri("/trackers/counter")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(request("a"))
                .header("X-Forwarded-For", "1.2.3.4")
                .exchange()
                .expectStatus()
                .isOk()
                .expectCookie()
                .exists(TrackerEndpoint.VISITOR_COOKIE_NAME)
                .expectBody()
                .jsonPath("$.counted")
                .isEqualTo(true);
        verify(eventPublisher).publishEvent(any(VisitedEvent.class));
    }

    @Test
    void shouldDeduplicateSameArticleFromSameIpWithoutCookie() {
        post(request("a"), null, "1.2.3.4").jsonPath("$.counted").isEqualTo(true);
        post(request("a"), null, "1.2.3.4").jsonPath("$.counted").isEqualTo(false);
    }

    @Test
    void shouldDeduplicateSameArticleByCookieFromDifferentIp() {
        post(request("a"), "visitor-cookie", "1.2.3.4").jsonPath("$.counted").isEqualTo(true);
        post(request("a"), "visitor-cookie", "5.6.7.8").jsonPath("$.counted").isEqualTo(false);
    }

    @Test
    void shouldCountDifferentArticleFromSameIpAndCookie() {
        post(request("a"), "visitor-cookie", "1.2.3.4").jsonPath("$.counted").isEqualTo(true);
        webClient
                .post()
                .uri("/trackers/counter")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(request("b"))
                .header("X-Forwarded-For", "1.2.3.4")
                .cookie(TrackerEndpoint.VISITOR_COOKIE_NAME, "visitor-cookie")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.counted")
                .isEqualTo(true);
    }

    @Test
    void shouldDefaultUpvoteDeltaToOne() {
        body(upvoteRequest("a", null), null, "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true)
                .jsonPath("$.delta")
                .isEqualTo(1);
        verify(eventPublisher)
                .publishEvent(argThat(event -> event instanceof UpvotedEvent upvote
                        && upvote.getDelta() == 1
                        && "a".equals(upvote.getName())
                        && "posts".equals(upvote.getPlural())
                        && "content.halo.run".equals(upvote.getGroup())));
    }

    @Test
    void shouldPublishNegativeDeltaForUpvoteCancellation() {
        body(upvoteRequest("a", -1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true)
                .jsonPath("$.delta")
                .isEqualTo(-1);
        verify(eventPublisher)
                .publishEvent(argThat(event -> event instanceof UpvotedEvent upvote && upvote.getDelta() == -1));
    }

    @Test
    void shouldDeduplicateDuplicateUpvoteFromSameIp() {
        body(upvoteRequest("a", 1), null, "1.2.3.4").jsonPath("$.changed").isEqualTo(true);
        body(upvoteRequest("a", 1), null, "1.2.3.4").jsonPath("$.changed").isEqualTo(false);
        verify(eventPublisher, times(1)).publishEvent(any(UpvotedEvent.class));
    }

    @Test
    void shouldDeduplicateDuplicateUpvoteByCookieFromDifferentIp() {
        body(upvoteRequest("a", 1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true);
        body(upvoteRequest("a", 1), "visitor-cookie", "5.6.7.8")
                .jsonPath("$.changed")
                .isEqualTo(false);
        verify(eventPublisher, times(1)).publishEvent(any(UpvotedEvent.class));
    }

    @Test
    void shouldToggleUpvoteCancelAndUpvoteAgain() {
        body(upvoteRequest("a", 1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true);
        body(upvoteRequest("a", -1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true);
        body(upvoteRequest("a", -1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(false);
        body(upvoteRequest("a", 1), "visitor-cookie", "1.2.3.4")
                .jsonPath("$.changed")
                .isEqualTo(true);
        verify(eventPublisher, times(3)).publishEvent(any(UpvotedEvent.class));
    }

    @Test
    void shouldIssueVisitorCookieForUpvoteWhenMissing() {
        webClient
                .post()
                .uri("/trackers/upvote")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(upvoteRequest("a", null))
                .header("X-Forwarded-For", "1.2.3.4")
                .exchange()
                .expectStatus()
                .isOk()
                .expectCookie()
                .httpOnly(TrackerEndpoint.VISITOR_COOKIE_NAME, true)
                .expectCookie()
                .path(TrackerEndpoint.VISITOR_COOKIE_NAME, "/")
                .expectCookie()
                .sameSite(TrackerEndpoint.VISITOR_COOKIE_NAME, "Lax");
    }

    @Test
    void shouldRejectInvalidUpvoteDelta() {
        for (int delta : new int[] {2, 0, -2}) {
            webClient
                    .post()
                    .uri("/trackers/upvote")
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(upvoteRequest("a", delta))
                    .exchange()
                    .expectStatus()
                    .isBadRequest();
        }
        verify(eventPublisher, never()).publishEvent(any(UpvotedEvent.class));
    }

    @Test
    void shouldRejectBlankPluralOrNameForUpvote() {
        webClient
                .post()
                .uri("/trackers/upvote")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(upvoteRequest("a", 1, " "))
                .exchange()
                .expectStatus()
                .isBadRequest();
        webClient
                .post()
                .uri("/trackers/upvote")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("""
                        {
                            "group": "content.halo.run",
                            "plural": "posts",
                            "name": ""
                        }
                        """)
                .exchange()
                .expectStatus()
                .isBadRequest();
        verify(eventPublisher, never()).publishEvent(any(UpvotedEvent.class));
    }

    private WebTestClient.BodyContentSpec post(String body, String cookie, String ip) {
        return body("/trackers/counter", body, cookie, ip);
    }

    private WebTestClient.BodyContentSpec body(String body, String cookie, String ip) {
        return body("/trackers/upvote", body, cookie, ip);
    }

    private WebTestClient.BodyContentSpec body(String uri, String body, String cookie, String ip) {
        var spec = webClient
                .post()
                .uri(uri)
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(body)
                .header("X-Forwarded-For", ip);
        if (cookie != null) {
            spec = spec.cookie(TrackerEndpoint.VISITOR_COOKIE_NAME, cookie);
        }
        return spec.exchange().expectStatus().isOk().expectBody();
    }

    private static String request(String name) {
        return """
                {
                    "group": "content.halo.run",
                    "plural": "posts",
                    "name": "%s"
                }
                """.formatted(name);
    }

    private static String upvoteRequest(String name, Integer delta, String plural) {
        return """
                {
                    "group": "content.halo.run",
                    "plural": "%s",
                    "name": "%s",
                    "delta": %d
                }
                """.formatted(plural, name, delta);
    }

    private static String upvoteRequest(String name, Integer delta) {
        if (delta == null) {
            return """
                    {
                        "group": "content.halo.run",
                        "plural": "posts",
                        "name": "%s"
                    }
                    """.formatted(name);
        }
        return upvoteRequest(name, delta, "posts");
    }
}
