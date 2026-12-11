package run.halo.app.garden.endpoint;

import static org.springdoc.core.fn.builders.apiresponse.Builder.responseBuilder;
import static org.springdoc.core.fn.builders.parameter.Builder.parameterBuilder;
import static org.springdoc.core.fn.builders.requestbody.Builder.requestBodyBuilder;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import org.springdoc.webflux.core.fn.SpringdocRouteBuilder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;
import run.halo.app.garden.endpoint.GardenDto.BookmarkResourceListDto;
import run.halo.app.garden.endpoint.GardenDto.MemoResourceListDto;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;
import run.halo.app.garden.service.GardenService;

@Component
public class GardenConsoleEndpoint implements CustomEndpoint {

    private static final String API_VERSION = "api.console.halo.run/v1alpha1";

    private final GardenService gardenService;

    public GardenConsoleEndpoint(GardenService gardenService) {
        this.gardenService = gardenService;
    }

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        var tag = "GardenV1alpha1Console";
        return SpringdocRouteBuilder.route()
                .GET(
                        "/garden/memos",
                        this::listMemos,
                        builder -> builder.operationId("listGardenMemosForConsole")
                                .tag(tag)
                                .response(responseBuilder().implementation(MemoResourceListDto.class)))
                .POST(
                        "/garden/memos",
                        this::createMemo,
                        builder -> builder.operationId("createGardenMemo")
                                .tag(tag)
                                .requestBody(requestBodyBuilder().implementation(GardenMemo.class))
                                .response(responseBuilder().implementation(GardenMemo.class)))
                .PUT(
                        "/garden/memos/{name}",
                        this::updateMemo,
                        builder -> builder.operationId("updateGardenMemo")
                                .tag(tag)
                                .parameter(parameterBuilder()
                                        .name("name")
                                        .in(ParameterIn.PATH)
                                        .required(true)
                                        .implementation(String.class))
                                .requestBody(requestBodyBuilder().implementation(GardenMemo.class))
                                .response(responseBuilder().implementation(GardenMemo.class)))
                .DELETE(
                        "/garden/memos/{name}",
                        this::deleteMemo,
                        builder -> builder.operationId("deleteGardenMemo")
                                .tag(tag)
                                .parameter(parameterBuilder()
                                        .name("name")
                                        .in(ParameterIn.PATH)
                                        .required(true)
                                        .implementation(String.class))
                                .response(responseBuilder().implementation(GardenMemo.class)))
                .GET(
                        "/garden/bookmarks",
                        this::listBookmarks,
                        builder -> builder.operationId("listGardenBookmarksForConsole")
                                .tag(tag)
                                .response(responseBuilder().implementation(BookmarkResourceListDto.class)))
                .POST(
                        "/garden/bookmarks",
                        this::createBookmark,
                        builder -> builder.operationId("createGardenBookmark")
                                .tag(tag)
                                .requestBody(requestBodyBuilder().implementation(GardenBookmark.class))
                                .response(responseBuilder().implementation(GardenBookmark.class)))
                .PUT(
                        "/garden/bookmarks/{name}",
                        this::updateBookmark,
                        builder -> builder.operationId("updateGardenBookmark")
                                .tag(tag)
                                .parameter(parameterBuilder()
                                        .name("name")
                                        .in(ParameterIn.PATH)
                                        .required(true)
                                        .implementation(String.class))
                                .requestBody(requestBodyBuilder().implementation(GardenBookmark.class))
                                .response(responseBuilder().implementation(GardenBookmark.class)))
                .DELETE(
                        "/garden/bookmarks/{name}",
                        this::deleteBookmark,
                        builder -> builder.operationId("deleteGardenBookmark")
                                .tag(tag)
                                .parameter(parameterBuilder()
                                        .name("name")
                                        .in(ParameterIn.PATH)
                                        .required(true)
                                        .implementation(String.class))
                                .response(responseBuilder().implementation(GardenBookmark.class)))
                .GET(
                        "/garden/profile",
                        this::getProfile,
                        builder -> builder.operationId("getGardenProfileForConsole")
                                .tag(tag)
                                .response(responseBuilder().implementation(GardenProfile.class)))
                .PUT(
                        "/garden/profile",
                        this::saveProfile,
                        builder -> builder.operationId("saveGardenProfile")
                                .tag(tag)
                                .requestBody(requestBodyBuilder().implementation(GardenProfile.class))
                                .response(responseBuilder().implementation(GardenProfile.class)))
                .build();
    }

    private Mono<ServerResponse> listMemos(ServerRequest request) {
        return gardenService.listMemoResources().collectList().flatMap(items -> {
            var response = new MemoResourceListDto(items, items.size());
            return ServerResponse.ok().bodyValue(response);
        });
    }

    private Mono<ServerResponse> createMemo(ServerRequest request) {
        return request.bodyToMono(GardenMemo.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Memo body is required.")))
                .filter(this::hasMemoContent)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Memo content is required.")))
                .flatMap(gardenService::createMemo)
                .flatMap(memo -> ServerResponse.ok().bodyValue(memo));
    }

    private Mono<ServerResponse> updateMemo(ServerRequest request) {
        return request.bodyToMono(GardenMemo.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Memo body is required.")))
                .filter(this::hasMemoContent)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Memo content is required.")))
                .flatMap(memo -> gardenService.updateMemo(request.pathVariable("name"), memo))
                .flatMap(memo -> ServerResponse.ok().bodyValue(memo));
    }

    private Mono<ServerResponse> deleteMemo(ServerRequest request) {
        return gardenService
                .deleteMemo(request.pathVariable("name"))
                .flatMap(memo -> ServerResponse.ok().bodyValue(memo));
    }

    private Mono<ServerResponse> listBookmarks(ServerRequest request) {
        return gardenService.listBookmarkResources().collectList().flatMap(items -> {
            var response = new BookmarkResourceListDto(items, items.size());
            return ServerResponse.ok().bodyValue(response);
        });
    }

    private Mono<ServerResponse> createBookmark(ServerRequest request) {
        return request.bodyToMono(GardenBookmark.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Bookmark body is required.")))
                .filter(this::hasBookmarkSummary)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Bookmark name and URL are required.")))
                .flatMap(gardenService::createBookmark)
                .flatMap(bookmark -> ServerResponse.ok().bodyValue(bookmark));
    }

    private Mono<ServerResponse> updateBookmark(ServerRequest request) {
        return request.bodyToMono(GardenBookmark.class)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Bookmark body is required.")))
                .filter(this::hasBookmarkSummary)
                .switchIfEmpty(Mono.error(() -> new ServerWebInputException("Bookmark name and URL are required.")))
                .flatMap(bookmark -> gardenService.updateBookmark(request.pathVariable("name"), bookmark))
                .flatMap(bookmark -> ServerResponse.ok().bodyValue(bookmark));
    }

    private Mono<ServerResponse> deleteBookmark(ServerRequest request) {
        return gardenService
                .deleteBookmark(request.pathVariable("name"))
                .flatMap(bookmark -> ServerResponse.ok().bodyValue(bookmark));
    }

    private Mono<ServerResponse> getProfile(ServerRequest request) {
        return gardenService
                .getProfileResource()
                .flatMap(profile -> ServerResponse.ok().bodyValue(profile))
                .switchIfEmpty(Mono.defer(() -> {
                    var profile = new GardenProfile();
                    var metadata = new run.halo.app.extension.Metadata();
                    metadata.setName(GardenProfile.DEFAULT_NAME);
                    profile.setMetadata(metadata);
                    profile.setSpec(new GardenProfile.Spec());
                    return ServerResponse.ok().bodyValue(profile);
                }));
    }

    private Mono<ServerResponse> saveProfile(ServerRequest request) {
        return request.bodyToMono(GardenProfile.class)
                .flatMap(gardenService::saveProfile)
                .flatMap(profile -> ServerResponse.ok().bodyValue(profile));
    }

    private boolean hasMemoContent(GardenMemo memo) {
        return memo != null
                && memo.getSpec() != null
                && StringUtils.hasText(memo.getSpec().getContent());
    }

    private boolean hasBookmarkSummary(GardenBookmark bookmark) {
        return bookmark != null
                && bookmark.getSpec() != null
                && StringUtils.hasText(bookmark.getSpec().getName())
                && StringUtils.hasText(bookmark.getSpec().getUrl());
    }

    @Override
    public GroupVersion groupVersion() {
        return GroupVersion.parseAPIVersion(API_VERSION);
    }
}
