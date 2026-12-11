package run.halo.app.garden;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;
import run.halo.app.garden.service.GardenService;

@ExtendWith(MockitoExtension.class)
class GardenServiceTest {

    @Mock
    ReactiveExtensionClient client;

    @Test
    void shouldCacheMemosAndInvalidateAfterCreate() {
        when(client.listAll(eq(GardenMemo.class), any(ListOptions.class), any(Sort.class)))
                .thenReturn(Flux.just(memo("cached")));
        when(client.create(any(GardenMemo.class))).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));
        var service = new GardenService(client);

        assertThat(service.listMemos().collectList().block()).extracting("id").containsExactly("cached");
        assertThat(service.listMemos().collectList().block()).extracting("id").containsExactly("cached");
        verify(client, times(1)).listAll(eq(GardenMemo.class), any(ListOptions.class), any(Sort.class));

        service.createMemo(memo("new")).block();
        assertThat(service.listMemos().collectList().block()).extracting("id").containsExactly("cached");
        verify(client, times(2)).listAll(eq(GardenMemo.class), any(ListOptions.class), any(Sort.class));
    }

    @Test
    void shouldReturnDefensiveProfileCopies() {
        var profile = new GardenProfile();
        profile.setMetadata(metadata(GardenProfile.DEFAULT_NAME));
        var spec = new GardenProfile.Spec();
        spec.setAuthorName("Author");
        spec.setCommentWebhookUrl("https://hooks.example.com/secret");
        profile.setSpec(spec);
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        var service = new GardenService(client);

        var first = service.getProfile().block();
        first.setAuthorName("Changed");
        var second = service.getProfile().block();

        assertThat(second.getAuthorName()).isEqualTo("Author");
        assertThat(second.getCommentWebhookUrl()).isEqualTo("https://hooks.example.com/secret");
        verify(client, times(1)).fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME);
    }

    @Test
    void shouldToggleReactionOncePerVisitor() {
        var memo = memo("memo");
        memo.getSpec().setThumbsUp(2);
        when(client.fetch(GardenMemo.class, "memo")).thenReturn(Mono.just(memo));
        when(client.update(memo)).thenReturn(Mono.just(memo));
        var service = new GardenService(client);

        assertThat(service.addReaction("memo", GardenService.EMOJI_THUMBS_UP, 1, "visitor")
                        .block()
                        .getReactions()
                        .getFirst()
                        .getCount())
                .isEqualTo(3);
        assertThat(service.addReaction("memo", GardenService.EMOJI_THUMBS_UP, 1, "visitor")
                        .block()
                        .getReactions()
                        .getFirst()
                        .getCount())
                .isEqualTo(3);
        assertThat(service.addReaction("memo", GardenService.EMOJI_THUMBS_UP, -1, "visitor")
                        .block()
                        .getReactions()
                        .getFirst()
                        .getCount())
                .isEqualTo(2);
        verify(client, times(2)).update(memo);
    }

    private static GardenMemo memo(String name) {
        var memo = new GardenMemo();
        memo.setMetadata(metadata(name));
        var spec = new GardenMemo.Spec();
        spec.setContent("memo");
        spec.setPublishedAt(Instant.parse("2026-01-01T00:00:00Z"));
        memo.setSpec(spec);
        return memo;
    }

    private static Metadata metadata(String name) {
        var metadata = new Metadata();
        metadata.setName(name);
        return metadata;
    }
}
