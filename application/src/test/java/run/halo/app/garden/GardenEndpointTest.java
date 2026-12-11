package run.halo.app.garden;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.endpoint.GardenDto.ReactionRequest;
import run.halo.app.garden.endpoint.GardenPublicEndpoint;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;
import run.halo.app.garden.service.GardenService;

@ExtendWith(MockitoExtension.class)
class GardenEndpointTest {

    @Mock
    ReactiveExtensionClient client;

    GardenService gardenService;

    WebTestClient webClient;

    @BeforeEach
    void setUp() {
        gardenService = new GardenService(client);
        webClient = WebTestClient.bindToRouterFunction(new GardenPublicEndpoint(gardenService).endpoint())
                .build();
    }

    @Test
    void shouldListMemosNewestFirstWithFrontendDtoShape() {
        var older = memo("older", Instant.parse("2026-01-01T08:00:00Z"));
        var newer = memo("newer", Instant.parse("2026-01-02T08:00:00Z"));
        newer.getSpec().setDisplayId("  #002  ");
        older.getSpec().setDisplayId("   ");
        when(client.listAll(eq(GardenMemo.class), any(ListOptions.class), any(Sort.class)))
                .thenReturn(Flux.just(older, newer));

        webClient
                .get()
                .uri("/memos")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.items[0].id")
                .isEqualTo("newer")
                .jsonPath("$.items[0].displayId")
                .isEqualTo("#002")
                .jsonPath("$.items[0].reactions[0].emoji")
                .isEqualTo("👍")
                .jsonPath("$.items[0].reactions[1].emoji")
                .isEqualTo("💡")
                .jsonPath("$.items[0].reactions[2].emoji")
                .isEqualTo("🔥")
                .jsonPath("$.items[0].createdAt")
                .isEqualTo(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
                        .withZone(ZoneId.systemDefault())
                        .format(Instant.parse("2026-01-02T08:00:00Z")))
                .jsonPath("$.items[1].id")
                .isEqualTo("older")
                .jsonPath("$.items[1].displayId")
                .doesNotExist();
    }

    @Test
    void shouldIncrementReactionAndReturnUpdatedMemo() {
        var memo = memo("hello", Instant.parse("2026-01-02T08:00:00Z"));
        when(client.fetch(GardenMemo.class, "hello")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("🔥"))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.id")
                .isEqualTo("hello")
                .jsonPath("$.reactions[2].count")
                .isEqualTo(1);

        verify(client).fetch(GardenMemo.class, "hello");
        verify(client).update(memo);
    }

    @Test
    void shouldIncrementReactionWithExplicitPositiveDelta() {
        var memo = memo("hello", Instant.parse("2026-01-02T08:00:00Z"));
        memo.getSpec().setThumbsUp(3);
        memo.getSpec().setIdea(4);
        when(client.fetch(GardenMemo.class, "hello")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("👍", 1))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(4)
                .jsonPath("$.reactions[1].count")
                .isEqualTo(4)
                .jsonPath("$.reactions[2].count")
                .isEqualTo(0);

        verify(client).update(memo);
    }

    @Test
    void shouldNotCountSameVisitorPositiveReactionTwice() {
        var memo = memo("hello", Instant.parse("2026-01-02T08:00:00Z"));
        when(client.fetch(GardenMemo.class, "hello")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .cookie("HALO_VISITOR_ID", "visitor-one")
                .bodyValue(new ReactionRequest("👍"))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(1);

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .cookie("HALO_VISITOR_ID", "visitor-one")
                .bodyValue(new ReactionRequest("👍"))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(1);

        verify(client, org.mockito.Mockito.times(1)).update(memo);
    }

    @Test
    void shouldCancelReactionWithNegativeDelta() {
        var memo = memo("hello", Instant.parse("2026-01-02T08:00:00Z"));
        memo.getSpec().setThumbsUp(3);
        memo.getSpec().setIdea(4);
        memo.getSpec().setFire(5);
        when(client.fetch(GardenMemo.class, "hello")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("💡", -1))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(3)
                .jsonPath("$.reactions[1].count")
                .isEqualTo(3)
                .jsonPath("$.reactions[2].count")
                .isEqualTo(5);

        verify(client).update(memo);
    }

    @Test
    void shouldClampCancelledReactionAtZero() {
        var memo = memo("hello", Instant.parse("2026-01-02T08:00:00Z"));
        memo.getSpec().setThumbsUp(0);
        memo.getSpec().setIdea(1);
        memo.getSpec().setFire(0);
        when(client.fetch(GardenMemo.class, "hello")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("👍", -1))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(0)
                .jsonPath("$.reactions[1].count")
                .isEqualTo(1);

        verify(client).update(memo);
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 0, -2})
    void shouldRejectInvalidReactionDelta(int delta) {
        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("👍", delta))
                .exchange()
                .expectStatus()
                .isBadRequest();

        verifyNoInteractions(client);
    }

    @Test
    void shouldRejectUnsupportedReaction() {
        when(client.fetch(GardenMemo.class, "hello"))
                .thenReturn(Mono.just(memo("hello", Instant.parse("2026-01-02T08:00:00Z"))));

        webClient
                .post()
                .uri("/memos/hello/reactions")
                .bodyValue(new ReactionRequest("👎"))
                .exchange()
                .expectStatus()
                .isBadRequest();
    }

    @Test
    void shouldGroupAndSortBookmarks() {
        when(client.listAll(eq(GardenBookmark.class), any(ListOptions.class), any(Sort.class)))
                .thenReturn(Flux.just(
                        bookmark("b-2", "group-b", "Second", 2, "Second item", 2),
                        bookmark("a-2", "group-a", "First", 1, "Later", 2),
                        bookmark("a-1", "group-a", "First", 1, "Earlier", 1)));

        webClient
                .get()
                .uri("/bookmarks")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.groups[0].id")
                .isEqualTo("group-a")
                .jsonPath("$.groups[0].items[0].id")
                .isEqualTo("a-1")
                .jsonPath("$.groups[0].items[1].id")
                .isEqualTo("a-2")
                .jsonPath("$.groups[1].id")
                .isEqualTo("group-b");
    }

    @Test
    void shouldReturnProfileSpecDirectly() {
        var profile = new GardenProfile();
        profile.setMetadata(metadata(GardenProfile.DEFAULT_NAME));
        var spec = new GardenProfile.Spec();
        spec.setAuthorName("Garden Author");
        spec.setCommentWebhookUrl("https://hooks.example.com/secret");
        profile.setSpec(spec);
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));

        webClient
                .get()
                .uri("/profile")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.authorName")
                .isEqualTo("Garden Author")
                .jsonPath("$.metadata")
                .doesNotExist()
                .jsonPath("$.commentWebhookUrl")
                .doesNotExist()
                .jsonPath("$.enableLlmProxy")
                .isEqualTo(true);
    }

    private static GardenMemo memo(String name, Instant publishedAt) {
        var memo = new GardenMemo();
        memo.setMetadata(metadata(name));
        var spec = new GardenMemo.Spec();
        spec.setContent("Garden content");
        spec.setTags(List.of("Halo"));
        spec.setImages(List.of());
        spec.setDevice("Web");
        spec.setLocation("Hangzhou");
        spec.setPublishedAt(publishedAt);
        memo.setSpec(spec);
        return memo;
    }

    private static GardenBookmark bookmark(
            String name, String groupId, String groupTitle, int groupOrder, String bookmarkName, int order) {
        var bookmark = new GardenBookmark();
        bookmark.setMetadata(metadata(name));
        var spec = new GardenBookmark.Spec();
        spec.setGroupId(groupId);
        spec.setGroupTitle(groupTitle);
        spec.setGroupDescription("Group description");
        spec.setGroupOrder(groupOrder);
        spec.setName(bookmarkName);
        spec.setUrl("https://example.com/" + name);
        spec.setComment("Bookmark comment");
        spec.setTags(List.of());
        spec.setOrder(order);
        bookmark.setSpec(spec);
        return bookmark;
    }

    private static Metadata metadata(String name) {
        var metadata = new Metadata();
        metadata.setName(name);
        return metadata;
    }
}
