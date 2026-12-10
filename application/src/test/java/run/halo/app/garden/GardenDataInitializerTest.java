package run.halo.app.garden;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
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
        assertThat(profile.getMetadata().getAnnotations())
                .containsEntry(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5");
        assertThat(profile.getSpec().getBio()).isEqualTo(GardenDataInitializer.DEFAULT_BIO);
        assertThat(profile.getSpec().getTools()).hasSize(3);
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getId)
                .containsExactly("json-formatter", "llm-health-check", "text-diff");
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getInteractiveId)
                .containsExactly("json-formatter", "llm-health-check", "text-diff");
        assertThat(profile.getSpec().getNowItems()).isNotEmpty();
        assertThat(profile.getSpec().getTechStack()).isNotEmpty();
        assertThat(profile.getSpec().getUses()).isNotEmpty();
        assertThat(profile.getSpec().getTimeline()).isNotEmpty();
        assertThat(profile.getSpec().getFriendLinks()).isNotEmpty();
    }

    @Test
    void shouldNotSeedNonEmptyGardenCollections() {
        var profile = existingProfile(Map.of());
        profile.getMetadata().setAnnotations(Map.of(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5"));
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client, times(0)).create(any());
        verify(client, never()).update(any());
    }

    @Test
    void shouldUpgradeBuiltInToolsForExistingProfile() {
        var oldTool = tool("custom-tool", "自定义工具");
        var retiredTools = new ArrayList<GardenProfile.ToolItemDto>();
        for (var id : List.of(
                "timestamp-converter",
                "prompt-builder",
                "base64-codec",
                "markdown-table",
                "color-palette",
                "token-estimator",
                "regex-tester",
                "jwt-decoder",
                "uuid-hash-generator")) {
            retiredTools.add(tool(id, id));
        }
        var jsonTool = tool("json-formatter", "旧版 JSON 格式化");
        var llmTool = tool("llm-health-check", "旧版 AI 接口测活");
        var duplicateJsonTool = tool("json-formatter", "重复的 JSON 格式化");
        var profile = existingProfile(Map.of("example.com/keep", "preserved"));
        profile.getMetadata().getAnnotations().put(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "2");
        profile.getSpec().getTools().addAll(0, retiredTools);
        profile.getSpec().getTools().addAll(List.of(jsonTool, duplicateJsonTool, llmTool));
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client, never()).create(any(GardenProfile.class));
        verify(client).update(profile);
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getId)
                .containsExactly("custom-tool", "json-formatter", "llm-health-check", "text-diff");
        assertThat(profile.getSpec().getTools().get(1)).isSameAs(jsonTool);
        assertThat(profile.getSpec().getTools().get(2)).isSameAs(llmTool);
        assertThat(profile.getMetadata().getAnnotations())
                .containsEntry(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5")
                .containsEntry("example.com/keep", "preserved");
    }

    @Test
    void shouldUpgradeUnannotatedProfileAndAddMissingBuiltInTools() {
        var profile = existingProfile(Map.of());
        profile.getSpec().getTools().add(tool("timestamp-converter", "时间戳转换"));
        profile.getSpec().getTools().add(tool("json-formatter", "JSON 格式化"));
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client).update(profile);
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getId)
                .containsExactly("custom-tool", "json-formatter", "llm-health-check", "text-diff");
        assertThat(profile.getMetadata().getAnnotations())
                .containsEntry(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5");
    }

    @Test
    void shouldNotUpgradeBuiltInToolsWhenAlreadyAtCurrentVersion() {
        var profile = existingProfile(Map.of(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5"));
        profile.getSpec().setBio(GardenDataInitializer.DEFAULT_BIO);
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client, never()).update(any());
        assertThat(profile.getSpec().getTools())
                .extracting(GardenProfile.ToolItemDto::getId)
                .containsExactly("custom-tool");
    }

    @Test
    void shouldBackfillBioWhenNullDuringVersionUpgrade() {
        var profile = existingProfile(Map.of(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "4"));
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client).update(profile);
        assertThat(profile.getSpec().getBio()).isEqualTo(GardenDataInitializer.DEFAULT_BIO);
        assertThat(profile.getMetadata().getAnnotations())
                .containsEntry(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5");
    }

    @Test
    void shouldBackfillBioWhenUnannotated() {
        var profile = existingProfile(Map.of());
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client).update(profile);
        assertThat(profile.getSpec().getBio()).isEqualTo(GardenDataInitializer.DEFAULT_BIO);
    }

    @Test
    void shouldPreserveExplicitEmptyBioDuringUpgrade() {
        var profile = existingProfile(Map.of(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "4"));
        profile.getSpec().setBio("");
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client).update(profile);
        assertThat(profile.getSpec().getBio()).isEmpty();
        assertThat(profile.getMetadata().getAnnotations())
                .containsEntry(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "5");
    }

    @Test
    void shouldPreserveCustomBioDuringUpgrade() {
        var profile = existingProfile(Map.of(GardenDataInitializer.BUILT_IN_TOOLS_VERSION_ANNOTATION, "4"));
        profile.getSpec().setBio("我的自定义简介");
        when(client.countBy(eq(GardenProfile.class), any(ListOptions.class))).thenReturn(Mono.just(1L));
        when(client.countBy(eq(GardenMemo.class), any(ListOptions.class))).thenReturn(Mono.just(2L));
        when(client.countBy(eq(GardenBookmark.class), any(ListOptions.class))).thenReturn(Mono.just(3L));
        when(client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)).thenReturn(Mono.just(profile));
        when(client.update(profile)).thenReturn(Mono.just(profile));

        new GardenDataInitializer(client)
                .onApplicationEvent(
                        new ApplicationReadyEvent(new SpringApplication(), new String[0], null, Duration.ZERO));

        verify(client).update(profile);
        assertThat(profile.getSpec().getBio()).isEqualTo("我的自定义简介");
    }

    private static GardenProfile existingProfile(Map<String, String> annotations) {
        var metadata = new Metadata();
        metadata.setName(GardenProfile.DEFAULT_NAME);
        metadata.setAnnotations(new HashMap<>(annotations));
        var spec = new GardenProfile.Spec();
        spec.setTools(new ArrayList<>(List.of(tool("custom-tool", "自定义工具"))));
        var profile = new GardenProfile();
        profile.setMetadata(metadata);
        profile.setSpec(spec);
        return profile;
    }

    private static GardenProfile.ToolItemDto tool(String id, String name) {
        var tool = new GardenProfile.ToolItemDto();
        tool.setId(id);
        tool.setName(name);
        return tool;
    }
}
