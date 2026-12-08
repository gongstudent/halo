package run.halo.app.garden;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.endpoint.GardenConsoleEndpoint;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;
import run.halo.app.garden.service.GardenService;

@ExtendWith(MockitoExtension.class)
class GardenConsoleEndpointTest {

    @Mock
    ReactiveExtensionClient client;

    WebTestClient webClient;

    @BeforeEach
    void setUp() {
        var service = new GardenService(client);
        webClient = WebTestClient.bindToRouterFunction(new GardenConsoleEndpoint(service).endpoint())
                .build();
    }

    @Test
    void shouldCreateUpdateAndDeleteMemoResources() {
        var memo = memo("memo-1");
        when(client.create(any(GardenMemo.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));
        when(client.fetch(GardenMemo.class, "memo-1")).thenReturn(Mono.just(memo));
        when(client.update(any(GardenMemo.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));
        when(client.get(GardenMemo.class, "memo-1")).thenReturn(Mono.just(memo));
        when(client.delete(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/garden/memos")
                .bodyValue(memo)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.name")
                .isEqualTo("memo-1")
                .jsonPath("$.spec.content")
                .isEqualTo("Memo content");

        webClient
                .put()
                .uri("/garden/memos/memo-1")
                .bodyValue(memo)
                .exchange()
                .expectStatus()
                .isOk();

        webClient.delete().uri("/garden/memos/memo-1").exchange().expectStatus().isOk();
    }

    @Test
    void shouldCreateBookmarkResource() {
        var bookmark = bookmark();
        when(client.create(any(GardenBookmark.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        webClient
                .post()
                .uri("/garden/bookmarks")
                .bodyValue(bookmark)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.name")
                .isEqualTo("bookmark-1")
                .jsonPath("$.spec.url")
                .isEqualTo("https://halo.run");
    }

    @Test
    void shouldKeepProvidedMemoNameAndReactionCountsOnCreate() {
        when(client.create(any(GardenMemo.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        var memo = memo("garden-memo-1");
        memo.getMetadata().setName("  garden-memo-1  ");
        memo.getSpec().setThumbsUp(7);
        memo.getSpec().setIdea(3);
        memo.getSpec().setFire(2);

        webClient
                .post()
                .uri("/garden/memos")
                .bodyValue(memo)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.name")
                .isEqualTo("garden-memo-1")
                .jsonPath("$.metadata.generateName")
                .doesNotExist()
                .jsonPath("$.spec.thumbsUp")
                .isEqualTo(7)
                .jsonPath("$.spec.idea")
                .isEqualTo(3)
                .jsonPath("$.spec.fire")
                .isEqualTo(2);
    }

    @Test
    void shouldGenerateNameWhenMemoNameIsBlank() {
        when(client.create(any(GardenMemo.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        var memo = memo("ignored");
        memo.getMetadata().setName("   ");
        memo.getMetadata().setGenerateName(null);

        webClient
                .post()
                .uri("/garden/memos")
                .bodyValue(memo)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.generateName")
                .isEqualTo("garden-memo-");
    }

    @Test
    void shouldReadAndCreateDefaultProfile() {
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.empty());
        var profile = new GardenProfile();
        profile.setMetadata(new Metadata());
        profile.getMetadata().setName(GardenProfile.DEFAULT_NAME);
        profile.setSpec(new GardenProfile.Spec());
        when(client.create(any(GardenProfile.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        webClient
                .get()
                .uri("/garden/profile")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.name")
                .isEqualTo(GardenProfile.DEFAULT_NAME);

        webClient
                .put()
                .uri("/garden/profile")
                .bodyValue(profile)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.metadata.name")
                .isEqualTo(GardenProfile.DEFAULT_NAME);
    }

    @Test
    void shouldListConsoleResourcesWithTotal() {
        when(client.listAll(eq(GardenMemo.class), any(ListOptions.class), any(Sort.class)))
                .thenReturn(Flux.just(memo("memo-1")));
        when(client.listAll(eq(GardenBookmark.class), any(ListOptions.class), any(Sort.class)))
                .thenReturn(Flux.just(bookmark()));

        webClient
                .get()
                .uri("/garden/memos")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.total")
                .isEqualTo(1)
                .jsonPath("$.items[0].metadata.name")
                .isEqualTo("memo-1");

        webClient
                .get()
                .uri("/garden/bookmarks")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.items[0].metadata.name")
                .isEqualTo("bookmark-1");
    }

    private static GardenMemo memo(String name) {
        var memo = new GardenMemo();
        memo.setMetadata(new Metadata());
        memo.getMetadata().setName(name);
        var spec = new GardenMemo.Spec();
        spec.setContent("Memo content");
        spec.setTags(List.of());
        spec.setImages(List.of());
        spec.setPublishedAt(Instant.parse("2026-01-01T00:00:00Z"));
        memo.setSpec(spec);
        return memo;
    }

    private static GardenBookmark bookmark() {
        var bookmark = new GardenBookmark();
        bookmark.setMetadata(new Metadata());
        bookmark.getMetadata().setName("bookmark-1");
        var spec = new GardenBookmark.Spec();
        spec.setName("Halo");
        spec.setUrl("https://halo.run");
        bookmark.setSpec(spec);
        return bookmark;
    }
}
