package run.halo.app.garden.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.garden.endpoint.LlmProbeRequest;
import run.halo.app.garden.extension.GardenProfile;

class LlmProbeServiceTest {

    private final GardenService gardenService = mock(GardenService.class);
    private final OutboundUrlGuard guard = new OutboundUrlGuard();
    private final LlmProbeService service = new LlmProbeService(gardenService, guard);

    @Test
    void shouldReturnForbiddenWhenAdministratorDisablesProxy() {
        var profile = new GardenProfile.Spec();
        profile.setEnableLlmProxy(false);
        when(gardenService.getProfile()).thenReturn(Mono.just(profile));

        assertStatus(
                service.probe(new LlmProbeRequest("https://api.openai.com/v1/models", "GET", null, null), "1.1.1.1"),
                HttpStatus.FORBIDDEN);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "http://127.0.0.1/v1/models",
                "http://169.254.169.254/latest/meta-data",
                "http://10.0.0.1/v1/models",
                "http://localhost/v1/models",
                "file:///etc/passwd",
                "ftp://example.com/file"
            })
    void shouldBlockPrivateLocalAndInvalidTargets(String url) {
        allowProxy();

        assertStatus(service.probe(new LlmProbeRequest(url, "GET", null, null), "1.1.1.1"), HttpStatus.BAD_REQUEST);
    }

    @Test
    void shouldRejectUnsupportedMethodAndOversizedBody() {
        allowProxy();
        var put = new LlmProbeRequest("https://api.openai.com/v1/models", "PUT", null, null);
        assertStatus(service.probe(put, "1.1.1.1"), HttpStatus.BAD_REQUEST);

        var oversized =
                new LlmProbeRequest("https://api.openai.com/v1/chat/completions", "POST", null, "x".repeat(32769));
        assertStatus(service.probe(oversized, "1.1.1.1"), HttpStatus.BAD_REQUEST);
    }

    @Test
    void shouldOnlyForwardAllowlistedHeadersWithoutSensitiveValuesInLogs() {
        var headers = LlmProbeService.safeHeaders(Map.of(
                "Authorization", "Bearer secret",
                "X-API-Key", "api-key",
                "Cookie", "session=secret",
                "Host", "evil.example",
                "X-Forwarded-For", "127.0.0.1",
                "Content-Type", "application/json"));

        assertThat(headers.headerNames()).containsExactlyInAnyOrder("authorization", "x-api-key", "content-type");
        assertThat(headers.getFirst("authorization")).isEqualTo("Bearer secret");
    }

    @Test
    void shouldWrapUpstreamStatusAndResponse() {
        allowProxy();
        var captured = new AtomicReference<org.springframework.web.reactive.function.client.ClientRequest>();
        ExchangeFunction exchange = request -> {
            captured.set(request);
            return Mono.just(ClientResponse.create(HttpStatus.UNAUTHORIZED)
                    .header("Content-Type", "application/json")
                    .body("{\"error\":\"invalid key\"}")
                    .build());
        };
        var client = WebClient.builder().exchangeFunction(exchange).build();
        var request = new LlmProbeRequest(
                "https://api.example.com/v1/models",
                "POST",
                Map.of("Authorization", "Bearer secret", "Cookie", "blocked"),
                "{}");

        var result = service.exchange(
                        client,
                        URI.create(request.getUrl()),
                        HttpMethod.valueOf(request.getMethod()),
                        request,
                        request.getBody())
                .block();

        assertThat(result).isNotNull();
        assertThat(result.status()).isEqualTo(401);
        assertThat(result.body()).isEqualTo("{\"error\":\"invalid key\"}");
        assertThat(result.contentType()).isEqualTo("application/json");
        assertThat(result.latencyMs()).isGreaterThanOrEqualTo(0);
        assertThat(captured.get().headers().containsHeader("authorization")).isTrue();
        assertThat(captured.get().headers().containsHeader("cookie")).isFalse();
    }

    @Test
    void shouldMapTransportFailuresToBadGateway() {
        allowProxy();
        var client = WebClient.builder()
                .exchangeFunction(request -> Mono.error(new IllegalStateException("offline")))
                .build();
        var request = new LlmProbeRequest("https://api.example.com/v1/models", "GET", null, null);

        assertStatus(
                service.exchange(client, URI.create(request.getUrl()), HttpMethod.GET, request, null),
                HttpStatus.BAD_GATEWAY);
    }

    private void allowProxy() {
        when(gardenService.getProfile()).thenAnswer(invocation -> Mono.just(new GardenProfile.Spec()));
    }

    private static void assertStatus(Mono<?> result, HttpStatus status) {
        assertThatThrownBy(result::block)
                .isInstanceOf(ResponseStatusException.class)
                .extracting(error -> ((ResponseStatusException) error).getStatusCode())
                .isEqualTo(status);
    }
}
