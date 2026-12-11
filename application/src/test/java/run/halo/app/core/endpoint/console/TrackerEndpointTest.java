package run.halo.app.core.endpoint.console;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;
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

    private WebTestClient.BodyContentSpec post(String body, String cookie, String ip) {
        var spec = webClient
                .post()
                .uri("/trackers/counter")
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
}
