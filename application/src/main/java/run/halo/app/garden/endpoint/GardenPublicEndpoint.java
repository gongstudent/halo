package run.halo.app.garden.endpoint;

import static org.springdoc.core.fn.builders.apiresponse.Builder.responseBuilder;
import static org.springdoc.core.fn.builders.parameter.Builder.parameterBuilder;
import static org.springdoc.core.fn.builders.requestbody.Builder.requestBodyBuilder;

import io.github.resilience4j.ratelimiter.RateLimiterRegistry;
import io.github.resilience4j.ratelimiter.RequestNotPermitted;
import io.github.resilience4j.reactor.ratelimiter.operator.RateLimiterOperator;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import java.util.function.Function;
import org.apache.commons.lang3.StringUtils;
import org.springdoc.webflux.core.fn.SpringdocRouteBuilder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;
import run.halo.app.core.endpoint.console.TrackerEndpoint;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;
import run.halo.app.garden.endpoint.GardenDto.BookmarkListDto;
import run.halo.app.garden.endpoint.GardenDto.MemoListDto;
import run.halo.app.garden.endpoint.GardenDto.ReactionRequest;
import run.halo.app.garden.service.GardenService;
import run.halo.app.garden.service.LlmProbeService;
import run.halo.app.infra.exception.RateLimitExceededException;
import run.halo.app.infra.utils.IpAddressUtils;

@Component
public class GardenPublicEndpoint implements CustomEndpoint {

    private static final String API_VERSION = "api.garden.halo.run/v1alpha1";

    private final GardenService gardenService;
    private final LlmProbeService llmProbeService;
    private final RateLimiterRegistry rateLimiterRegistry;

    public GardenPublicEndpoint(GardenService gardenService) {
        this(gardenService, null, null);
    }

    @Autowired
    public GardenPublicEndpoint(
            GardenService gardenService, LlmProbeService llmProbeService, RateLimiterRegistry rateLimiterRegistry) {
        this.gardenService = gardenService;
        this.llmProbeService = llmProbeService;
        this.rateLimiterRegistry = rateLimiterRegistry;
    }

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        var tag = "GardenV1alpha1Public";
        return SpringdocRouteBuilder.route()
                .GET(
                        "/memos",
                        this::listMemos,
                        builder -> builder.operationId("listGardenMemos")
                                .tag(tag)
                                .description("List public garden memos ordered by newest first.")
                                .response(responseBuilder().implementation(MemoListDto.class)))
                .POST(
                        "/memos/{name}/reactions",
                        this::addReaction,
                        builder -> builder.operationId("addGardenMemoReaction")
                                .tag(tag)
                                .description("Increment one reaction counter of a garden memo.")
                                .parameter(parameterBuilder()
                                        .name("name")
                                        .in(ParameterIn.PATH)
                                        .required(true)
                                        .implementation(String.class))
                                .requestBody(requestBodyBuilder().implementation(ReactionRequest.class))
                                .response(responseBuilder().implementation(GardenDto.MemoDto.class)))
                .GET(
                        "/bookmarks",
                        this::listBookmarks,
                        builder -> builder.operationId("listGardenBookmarks")
                                .tag(tag)
                                .description("List public garden bookmarks grouped by category.")
                                .response(responseBuilder().implementation(BookmarkListDto.class)))
                .GET(
                        "/profile",
                        this::getProfile,
                        builder -> builder.operationId("getGardenProfile")
                                .tag(tag)
                                .description("Get the public Digital Garden profile.")
                                .response(responseBuilder()
                                        .implementation(run.halo.app.garden.extension.GardenProfile.Spec.class)))
                .POST(
                        "/tools/llm-probe",
                        this::probeLlm,
                        builder -> builder.operationId("probeGardenLlmEndpoint")
                                .tag(tag)
                                .description(
                                        "Probe a public LLM API endpoint without exposing the browser to SSRF risks.")
                                .requestBody(requestBodyBuilder().implementation(LlmProbeRequest.class))
                                .response(responseBuilder().implementation(LlmProbeResponse.class)))
                .build();
    }

    private Mono<ServerResponse> listMemos(ServerRequest request) {
        return gardenService.listMemos().collectList().flatMap(items -> {
            var response = new MemoListDto();
            response.setItems(items);
            return ServerResponse.ok().bodyValue(response);
        });
    }

    private Mono<ServerResponse> addReaction(ServerRequest request) {
        return request.bodyToMono(ReactionRequest.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Reaction body is required.")))
                .flatMap(reaction -> gardenService.addReaction(
                        request.pathVariable("name"), reaction.getEmoji(), reaction.getDelta(), visitorKey(request)))
                .flatMap(memo -> ServerResponse.ok()
                        .contentType(MediaType.APPLICATION_JSON)
                        .bodyValue(memo))
                .transformDeferred(rateLimiterRegistry == null ? passThrough() : reactionRateLimit(request))
                .onErrorMap(RequestNotPermitted.class, RateLimitExceededException::new);
    }

    private Mono<ServerResponse> listBookmarks(ServerRequest request) {
        return gardenService.listBookmarkGroups().collectList().flatMap(groups -> {
            var response = new BookmarkListDto();
            response.setGroups(groups);
            return ServerResponse.ok().bodyValue(response);
        });
    }

    private Mono<ServerResponse> getProfile(ServerRequest request) {
        return gardenService.getProfile().flatMap(profile -> {
            profile.setCommentWebhookUrl(null);
            if (profile.getEnableLlmProxy() == null) {
                profile.setEnableLlmProxy(true);
            }
            return ServerResponse.ok().bodyValue(profile);
        });
    }

    private Mono<ServerResponse> probeLlm(ServerRequest request) {
        if (llmProbeService == null) {
            return Mono.error(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "LLM probe is unavailable."));
        }
        return request.bodyToMono(LlmProbeRequest.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("LLM probe body is required.")))
                .flatMap(probeRequest -> llmProbeService.probe(probeRequest, IpAddressUtils.getIpAddress(request)))
                .flatMap(result -> ServerResponse.ok().bodyValue(result));
    }

    private RateLimiterOperator<ServerResponse> reactionRateLimit(ServerRequest request) {
        var ip = IpAddressUtils.getIpAddress(request);
        return RateLimiterOperator.of(
                rateLimiterRegistry.rateLimiter("garden-reaction-from-ip-" + ip, "garden-reaction"));
    }

    private static Function<Mono<ServerResponse>, Mono<ServerResponse>> passThrough() {
        return mono -> mono;
    }

    private static String visitorKey(ServerRequest request) {
        var cookie = request.cookies().getFirst(TrackerEndpoint.VISITOR_COOKIE_NAME);
        if (cookie != null && StringUtils.isNotBlank(cookie.getValue())) {
            return "cookie:" + cookie.getValue().trim();
        }
        var ip = IpAddressUtils.getIpAddress(request);
        return StringUtils.isBlank(ip) || "unknown".equalsIgnoreCase(ip) ? null : "ip:" + ip;
    }

    @Override
    public GroupVersion groupVersion() {
        return GroupVersion.parseAPIVersion(API_VERSION);
    }
}
