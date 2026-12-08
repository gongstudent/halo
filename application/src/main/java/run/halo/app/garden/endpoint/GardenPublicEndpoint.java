package run.halo.app.garden.endpoint;

import static org.springdoc.core.fn.builders.apiresponse.Builder.responseBuilder;
import static org.springdoc.core.fn.builders.requestbody.Builder.requestBodyBuilder;

import org.springdoc.webflux.core.fn.SpringdocRouteBuilder;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;
import run.halo.app.garden.endpoint.GardenDto.BookmarkListDto;
import run.halo.app.garden.endpoint.GardenDto.MemoListDto;
import run.halo.app.garden.endpoint.GardenDto.ReactionRequest;
import run.halo.app.garden.service.GardenService;

@Component
public class GardenPublicEndpoint implements CustomEndpoint {

    private static final String API_VERSION = "api.garden.halo.run/v1alpha1";

    private final GardenService gardenService;

    public GardenPublicEndpoint(GardenService gardenService) {
        this.gardenService = gardenService;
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
                        request.pathVariable("name"), reaction.getEmoji(), reaction.getDelta()))
                .flatMap(memo -> ServerResponse.ok()
                        .contentType(MediaType.APPLICATION_JSON)
                        .bodyValue(memo));
    }

    private Mono<ServerResponse> listBookmarks(ServerRequest request) {
        return gardenService.listBookmarkGroups().collectList().flatMap(groups -> {
            var response = new BookmarkListDto();
            response.setGroups(groups);
            return ServerResponse.ok().bodyValue(response);
        });
    }

    private Mono<ServerResponse> getProfile(ServerRequest request) {
        return gardenService.getProfile().flatMap(profile -> ServerResponse.ok().bodyValue(profile));
    }

    @Override
    public GroupVersion groupVersion() {
        return GroupVersion.parseAPIVersion(API_VERSION);
    }
}
