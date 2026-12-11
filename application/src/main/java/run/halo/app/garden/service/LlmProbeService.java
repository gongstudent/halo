package run.halo.app.garden.service;

import io.github.resilience4j.ratelimiter.RateLimiterRegistry;
import io.github.resilience4j.ratelimiter.RequestNotPermitted;
import io.github.resilience4j.reactor.ratelimiter.operator.RateLimiterOperator;
import java.net.URI;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.garden.endpoint.LlmProbeRequest;
import run.halo.app.garden.endpoint.LlmProbeResponse;
import run.halo.app.infra.exception.RateLimitExceededException;

@Service
public class LlmProbeService {

    static final int MAX_BODY_BYTES = 32 * 1024;
    static final int MAX_RESPONSE_BYTES = 512 * 1024;
    static final Duration RESPONSE_TIMEOUT = Duration.ofSeconds(15);
    static final Set<String> ALLOWED_HEADERS =
            Set.of("authorization", "x-api-key", "x-goog-api-key", "anthropic-version", "content-type", "accept");

    private final GardenService gardenService;
    private final OutboundUrlGuard outboundUrlGuard;
    private final RateLimiterRegistry rateLimiterRegistry;

    @Autowired
    public LlmProbeService(
            GardenService gardenService, OutboundUrlGuard outboundUrlGuard, RateLimiterRegistry rateLimiterRegistry) {
        this.gardenService = gardenService;
        this.outboundUrlGuard = outboundUrlGuard;
        this.rateLimiterRegistry = rateLimiterRegistry;
    }

    public LlmProbeService(GardenService gardenService, OutboundUrlGuard outboundUrlGuard) {
        this(gardenService, outboundUrlGuard, null);
    }

    public Mono<LlmProbeResponse> probe(LlmProbeRequest request, String clientIp) {
        return gardenService
                .getProfile()
                .flatMap(profile -> {
                    if (Boolean.FALSE.equals(profile.getEnableLlmProxy())) {
                        return Mono.error(new ResponseStatusException(
                                HttpStatus.FORBIDDEN, "LLM proxy is disabled by administrator."));
                    }
                    return Mono.defer(() -> execute(request));
                })
                .transformDeferred(rateLimiterRegistry == null ? passThrough() : applyRateLimit(clientIp))
                .onErrorMap(RequestNotPermitted.class, RateLimitExceededException::new);
    }

    private Mono<LlmProbeResponse> execute(LlmProbeRequest request) {
        if (request == null) {
            return invalid("LLM probe request body is required.");
        }
        var method =
                request.getMethod() == null ? "" : request.getMethod().trim().toUpperCase(Locale.ROOT);
        if (!"GET".equals(method) && !"POST".equals(method)) {
            return invalid("Only GET and POST methods are allowed.");
        }
        var body = request.getBody();
        if (body != null && body.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_BODY_BYTES) {
            return invalid("The request body must not exceed 32 KB.");
        }
        if (!StringUtils.hasText(request.getUrl())) {
            return invalid("URL is required.");
        }
        final URI uri;
        try {
            uri = URI.create(request.getUrl().trim());
        } catch (IllegalArgumentException error) {
            return invalid("URL is invalid.");
        }
        if (uri.getRawFragment() != null) {
            return invalid("URL fragments are not allowed.");
        }
        return outboundUrlGuard
                .validateAndResolve(uri)
                .flatMap(target -> send(target.uri(), target.addresses(), HttpMethod.valueOf(method), request, body));
    }

    private Mono<LlmProbeResponse> send(
            URI uri,
            java.util.List<java.net.InetAddress> addresses,
            HttpMethod method,
            LlmProbeRequest request,
            String body) {
        return exchange(
                outboundUrlGuard.pinnedWebClient(addresses.getFirst(), RESPONSE_TIMEOUT, MAX_RESPONSE_BYTES),
                uri,
                method,
                request,
                body);
    }

    Mono<LlmProbeResponse> exchange(
            WebClient webClient, URI uri, HttpMethod method, LlmProbeRequest request, String body) {
        var started = System.nanoTime();
        WebClient.RequestBodySpec bodySpec = webClient.method(method).uri(uri);
        var headers = safeHeaders(request.getHeaders());
        if (!headers.isEmpty()) {
            bodySpec = (WebClient.RequestBodySpec) bodySpec.headers(httpHeaders -> httpHeaders.putAll(headers));
        }
        WebClient.RequestHeadersSpec<?> requestSpec =
                body != null && !body.isEmpty() ? bodySpec.bodyValue(body) : bodySpec;
        return requestSpec
                .exchangeToMono(response -> {
                    var contentType = response.headers()
                            .contentType()
                            .map(MediaType::toString)
                            .orElse("");
                    return response.bodyToMono(String.class)
                            .defaultIfEmpty("")
                            .map(responseBody -> new LlmProbeResponse(
                                    response.statusCode().value(),
                                    TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started),
                                    truncateUtf8(responseBody, MAX_RESPONSE_BYTES),
                                    contentType));
                })
                .onErrorResume(error -> Mono.error(new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "The LLM endpoint could not be reached or returned an invalid response.")));
    }

    private RateLimiterOperator<LlmProbeResponse> applyRateLimit(String clientIp) {
        var key = StringUtils.hasText(clientIp) ? clientIp.trim() : "unknown";
        return RateLimiterOperator.of(rateLimiterRegistry.rateLimiter("llm-probe-from-ip-" + key, "llm-probe"));
    }

    private static Function<Mono<LlmProbeResponse>, Mono<LlmProbeResponse>> passThrough() {
        return mono -> mono;
    }

    static HttpHeaders safeHeaders(Map<String, String> source) {
        var headers = new HttpHeaders();
        if (source == null) {
            return headers;
        }
        source.forEach((name, value) -> {
            if (name != null && value != null) {
                var normalized = name.trim().toLowerCase(Locale.ROOT);
                if (ALLOWED_HEADERS.contains(normalized)) {
                    headers.add(normalized, value.replace("\r", "").replace("\n", ""));
                }
            }
        });
        return headers;
    }

    private static String truncateUtf8(String value, int maxBytes) {
        if (value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= maxBytes) {
            return value;
        }
        var result = new StringBuilder();
        var used = 0;
        for (var index = 0; index < value.length(); ) {
            var codePoint = value.codePointAt(index);
            var piece = new String(Character.toChars(codePoint));
            var bytes = piece.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
            if (used + bytes > maxBytes) {
                break;
            }
            result.append(piece);
            used += bytes;
            index += Character.charCount(codePoint);
        }
        return result.toString();
    }

    private static <T> Mono<T> invalid(String message) {
        return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, message));
    }
}
