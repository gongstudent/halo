package run.halo.app.garden;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;

@ExtendWith(MockitoExtension.class)
class GardenDataInitializerTest {

    @Mock
    ReactiveExtensionClient client;

    @Test
    void shouldSeedEmptyGardenCollections() {
        when(client.countBy(any(), any(ListOptions.class))).thenReturn(Mono.just(0L));
        when(client.create(any())).thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client, times(1)).create(any(GardenProfile.class));
        verify(client, times(6)).create(any(GardenMemo.class));
        verify(client, times(13)).create(any(GardenBookmark.class));

        var profileCaptor = ArgumentCaptor.forClass(GardenProfile.class);
        verify(client).create(profileCaptor.capture());
        var profile = profileCaptor.getValue();
        assertThat(profile.getMetadata().getName()).isEqualTo("default");
        assertThat(profile.getSpec().getTools()).hasSize(6);
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getInteractiveId)
                .contains("json-formatter", "timestamp-converter", "prompt-builder", "base64-codec");
        assertThat(profile.getSpec().getNowItems()).isNotEmpty();
        assertThat(profile.getSpec().getTechStack()).isNotEmpty();
        assertThat(profile.getSpec().getUses()).isNotEmpty();
        assertThat(profile.getSpec().getTimeline()).isNotEmpty();
        assertThat(profile.getSpec().getFriendLinks()).isNotEmpty();
    }

    @Test
    void shouldNotSeedNonEmptyGardenCollections() {
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client, times(0)).create(any());
    }
}
