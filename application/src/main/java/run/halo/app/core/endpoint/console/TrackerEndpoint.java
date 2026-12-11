package run.halo.app.core.endpoint.console;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;
import static org.springdoc.core.fn.builders.apiresponse.Builder.responseBuilder;
import static org.springdoc.core.fn.builders.content.Builder.contentBuilder;
import static org.springdoc.core.fn.builders.requestbody.Builder.requestBodyBuilder;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.apache.commons.lang3.StringUtils;
import org.springdoc.core.fn.builders.schema.Builder;
import org.springdoc.webflux.core.fn.SpringdocRouteBuilder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.util.Assert;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.event.post.DownvotedEvent;
import run.halo.app.event.post.UpvotedEvent;
import run.halo.app.event.post.VisitedEvent;
import run.halo.app.extension.GroupVersion;
import run.halo.app.infra.utils.IpAddressUtils;

/**
 * Metrics counter endpoint.
 *
 * @author guqing
 * @since 2.0.0
 */
@Component
public class TrackerEndpoint implements CustomEndpoint {

    public static final String VISITOR_COOKIE_NAME = "HALO_VISITOR_ID";

    private final ApplicationEventPublisher eventPublisher;
    private final VisitDeduplicationService visitDeduplicationService;
    private final VoteDeduplicationService voteDeduplicationService;

    @Autowired
    public TrackerEndpoint(
            ApplicationEventPublisher eventPublisher,
            VisitDeduplicationService visitDeduplicationService,
            VoteDeduplicationService voteDeduplicationService) {
        this.eventPublisher = eventPublisher;
        this.visitDeduplicationService = visitDeduplicationService;
        this.voteDeduplicationService = voteDeduplicationService;
    }

    public TrackerEndpoint(
            ApplicationEventPublisher eventPublisher, VisitDeduplicationService visitDeduplicationService) {
        this(eventPublisher, visitDeduplicationService, new VoteDeduplicationService());
    }

    public TrackerEndpoint(ApplicationEventPublisher eventPublisher) {
        this(eventPublisher, new VisitDeduplicationService(), new VoteDeduplicationService());
    }

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        var tag = "MetricsV1alpha1Public";
        return SpringdocRouteBuilder.route()
                .POST(
                        "trackers/counter",
                        this::increaseVisit,
                        builder -> builder.operationId("count")
                                .description("Count an extension resource visits.")
                                .tag(tag)
                                .requestBody(requestBodyBuilder()
                                        .required(true)
                                        .content(contentBuilder()
                                                .mediaType(MediaType.APPLICATION_JSON_VALUE)
                                                .schema(Builder.schemaBuilder().implementation(CounterRequest.class))))
                                .response(responseBuilder().implementation(Void.class)))
                .POST(
                        "trackers/upvote",
                        this::upvote,
                        builder -> builder.operationId("upvote")
                                .description("Upvote an extension resource.")
                                .tag(tag)
                                .requestBody(requestBodyBuilder()
                                        .required(true)
                                        .content(contentBuilder()
                                                .mediaType(MediaType.APPLICATION_JSON_VALUE)
                                                .schema(Builder.schemaBuilder().implementation(VoteRequest.class))))
                                .response(responseBuilder().implementation(VoteResponse.class)))
                .POST(
                        "trackers/downvote",
                        this::downvote,
                        builder -> builder.operationId("downvote")
                                .description("Downvote an extension resource.")
                                .tag(tag)
                                .requestBody(requestBodyBuilder()
                                        .required(true)
                                        .content(contentBuilder()
                                                .mediaType(MediaType.APPLICATION_JSON_VALUE)
                                                .schema(Builder.schemaBuilder().implementation(VoteRequest.class))))
                                .response(responseBuilder().implementation(Void.class)))
                .build();
    }

    private Mono<ServerResponse> increaseVisit(ServerRequest request) {
        return request.bodyToMono(CounterRequest.class)
                .switchIfEmpty(Mono.error(new IllegalArgumentException("Counter request body must not be empty")))
                .flatMap(counterRequest -> {
                    var plural = counterRequest.plural();
                    var name = counterRequest.name();
                    if (StringUtils.isBlank(plural)) {
                        return Mono.error(new IllegalArgumentException("The plural must not be blank."));
                    }
                    if (StringUtils.isBlank(name)) {
                        return Mono.error(new IllegalArgumentException("The name must not be blank."));
                    }
                    var ip = IpAddressUtils.getIpAddress(request);
                    var incomingCookie = request.cookies().getFirst(VISITOR_COOKIE_NAME);
                    var incomingCookieValue = incomingCookie == null ? null : incomingCookie.getValue();
                    var hasValidIncomingCookie = isValidVisitorCookie(incomingCookieValue);
                    var newVisitorId =
                            hasValidIncomingCookie ? null : UUID.randomUUID().toString();
                    var effectiveVisitorId = hasValidIncomingCookie ? incomingCookieValue : newVisitorId;
                    var counted = visitDeduplicationService.tryAcquire(
                            counterRequest.group(), plural, name, ip, effectiveVisitorId);
                    if (counted) {
                        eventPublisher.publishEvent(new VisitedEvent(
                                this, StringUtils.defaultString(counterRequest.group()), name, plural));
                    }
                    var responseBuilder = ServerResponse.ok().contentType(MediaType.APPLICATION_JSON);
                    if (newVisitorId != null) {
                        var cookie = ResponseCookie.from(VISITOR_COOKIE_NAME, newVisitorId)
                                .httpOnly(true)
                                .path("/")
                                .maxAge(Duration.ofDays(365))
                                .sameSite("Lax")
                                .build();
                        responseBuilder.cookie(cookie);
                    }
                    return responseBuilder.bodyValue(Map.of("counted", counted));
                });
    }

    private static boolean isValidVisitorCookie(String visitorCookie) {
        return visitorCookie != null && visitorCookie.matches("[A-Za-z0-9_-]{8,128}");
    }

    private Mono<ServerResponse> upvote(ServerRequest request) {
        return request.bodyToMono(VoteRequest.class)
                .switchIfEmpty(Mono.error(new IllegalArgumentException("Upvote request body must not be empty")))
                .flatMap(voteRequest -> {
                    var plural = voteRequest.plural();
                    var name = voteRequest.name();
                    if (StringUtils.isBlank(plural)) {
                        return Mono.error(new ServerWebInputException("The plural must not be blank."));
                    }
                    if (StringUtils.isBlank(name)) {
                        return Mono.error(new ServerWebInputException("The name must not be blank."));
                    }
                    int resolvedDelta = voteRequest.delta() == null ? 1 : voteRequest.delta();
                    if (resolvedDelta != 1 && resolvedDelta != -1) {
                        return Mono.error(new ServerWebInputException("Vote delta must be 1 or -1."));
                    }
                    var group = StringUtils.defaultString(voteRequest.group());
                    var ip = IpAddressUtils.getIpAddress(request);
                    var incomingCookie = request.cookies().getFirst(VISITOR_COOKIE_NAME);
                    var incomingCookieValue = incomingCookie == null ? null : incomingCookie.getValue();
                    var hasValidIncomingCookie = isValidVisitorCookie(incomingCookieValue);
                    var newVisitorId =
                            hasValidIncomingCookie ? null : UUID.randomUUID().toString();
                    var effectiveVisitorId = hasValidIncomingCookie ? incomingCookieValue : newVisitorId;
                    var changed = voteDeduplicationService.tryVote(
                            group, plural, name, ip, effectiveVisitorId, resolvedDelta);
                    if (changed) {
                        eventPublisher.publishEvent(new UpvotedEvent(this, group, name, plural, resolvedDelta));
                    }
                    var responseBuilder = ServerResponse.ok().contentType(MediaType.APPLICATION_JSON);
                    if (newVisitorId != null) {
                        var cookie = ResponseCookie.from(VISITOR_COOKIE_NAME, newVisitorId)
                                .httpOnly(true)
                                .path("/")
                                .maxAge(Duration.ofDays(365))
                                .sameSite("Lax")
                                .build();
                        responseBuilder.cookie(cookie);
                    }
                    return responseBuilder.bodyValue(new VoteResponse(changed, resolvedDelta));
                });
    }

    private Mono<ServerResponse> downvote(ServerRequest request) {
        return request.bodyToMono(VoteRequest.class)
                .switchIfEmpty(Mono.error(new IllegalArgumentException("Downvote request body must not be empty")))
                .doOnNext(voteRequest -> {
                    eventPublisher.publishEvent(
                            new DownvotedEvent(this, voteRequest.group(), voteRequest.name(), voteRequest.plural()));
                })
                .then(ServerResponse.ok().build());
    }

    /**
     * Payload for voting on an extension resource.
     *
     * @param group API group of the extension resource
     * @param name extension resource {@code metadata.name}
     * @param plural plural name of the extension resource
     * @param delta vote delta: {@code 1} to upvote, {@code -1} to cancel upvote
     */
    public record VoteRequest(
            @Schema(requiredMode = REQUIRED) String group,

            @Schema(requiredMode = REQUIRED) String name,

            @Schema(requiredMode = REQUIRED) String plural,

            @Schema(description = "Vote delta: 1 to upvote, -1 to cancel upvote.", defaultValue = "1")
            Integer delta) {
        /** Convenience constructor defaulting the vote delta to {@code 1}. */
        public VoteRequest(String group, String name, String plural) {
            this(group, name, plural, 1);
        }
    }

    /**
     * Result of an upvote request.
     *
     * @param changed whether the vote actually changed the visitor's state
     * @param delta the resolved vote delta
     */
    public record VoteResponse(boolean changed, int delta) {}

    /**
     * Payload for counting a visit to an extension resource.
     *
     * @param group API group of the extension resource
     * @param plural plural name of the extension resource
     * @param name extension resource {@code metadata.name}
     * @param hostname visitor host name
     * @param screen visitor screen size or display descriptor
     * @param language visitor browser language
     * @param referrer referrer URL of the visit
     */
    public record CounterRequest(
            String group,

            @Schema(requiredMode = REQUIRED) String plural,

            @Schema(requiredMode = REQUIRED) String name,

            String hostname,

            String screen,

            String language,

            String referrer) {
        /** Construct counter request. group and session uid can be empty. */
        public CounterRequest {
            Assert.notNull(plural, "The plural must not be null.");
            Assert.notNull(name, "The name must not be null.");
            group = StringUtils.defaultString(group);
        }
    }

    @Override
    public GroupVersion groupVersion() {
        return new GroupVersion("api.halo.run", "v1alpha1");
    }
}
