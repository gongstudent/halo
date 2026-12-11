package run.halo.app.garden;

import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.csrf;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.security.core.userdetails.ReactiveUserDetailsService;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.Role;
import run.halo.app.core.user.service.RoleService;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.infra.AnonymousUserConst;

@SpringBootTest
@AutoConfigureWebTestClient
@DirtiesContext
class GardenSecurityIntegrationTest {

    private static final String PUBLIC_API = "/apis/api.garden.halo.run/v1alpha1";
    private static final String CONSOLE_API = "/apis/api.console.halo.run/v1alpha1";

    @Autowired
    WebTestClient webClient;

    @Autowired
    ReactiveExtensionClient client;

    @MockitoBean
    RoleService roleService;

    @MockitoSpyBean
    ReactiveUserDetailsService userDetailsService;

    @BeforeEach
    void setUp() {
        when(userDetailsService.findByUsername(eq(AnonymousUserConst.PRINCIPAL)))
                .thenReturn(Mono.empty());
        webClient = webClient.mutateWith(csrf());
    }

    @Test
    void anonymousCanReadPublicEndpointsAndReact() {
        stubAnonymousRole(publicRules());
        createMemo("public-memo");

        webClient
                .get()
                .uri(PUBLIC_API + "/memos")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.items[0].id")
                .isEqualTo("public-memo");

        webClient.get().uri(PUBLIC_API + "/bookmarks").exchange().expectStatus().isOk();

        webClient.get().uri(PUBLIC_API + "/profile").exchange().expectStatus().isOk();

        webClient
                .post()
                .uri(PUBLIC_API + "/memos/public-memo/reactions")
                .bodyValue(java.util.Map.of("emoji", "👍"))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.reactions[0].count")
                .isEqualTo(1);
    }

    @Test
    void anonymousCannotAccessConsoleGardenEndpoints() {
        stubAnonymousRole(List.of());

        webClient
                .get()
                .uri(CONSOLE_API + "/garden/memos")
                .header("X-Requested-With", "XMLHttpRequest")
                .exchange()
                .expectStatus()
                .isUnauthorized();

        webClient
                .get()
                .uri(CONSOLE_API + "/garden/bookmarks")
                .header("X-Requested-With", "XMLHttpRequest")
                .exchange()
                .expectStatus()
                .isUnauthorized();

        webClient
                .get()
                .uri(CONSOLE_API + "/garden/profile")
                .header("X-Requested-With", "XMLHttpRequest")
                .exchange()
                .expectStatus()
                .isUnauthorized();

        webClient
                .post()
                .uri(CONSOLE_API + "/garden/memos")
                .header("X-Requested-With", "XMLHttpRequest")
                .bodyValue("{}")
                .exchange()
                .expectStatus()
                .isUnauthorized();
    }

    @Test
    void anonymousCanPostLlmProbe() {
        stubAnonymousRole(publicRules());

        webClient
                .post()
                .uri(PUBLIC_API + "/tools/llm-probe")
                .bodyValue(java.util.Map.of(
                        "url", "http://127.0.0.1/v1/models",
                        "method", "GET"))
                .exchange()
                .expectStatus()
                .isBadRequest();
    }

    @Test
    @WithMockUser(roles = "garden-admin")
    void adminCanAccessConsoleGardenEndpoints() {
        var role = new Role();
        role.setMetadata(new Metadata());
        role.getMetadata().setName("garden-admin");
        role.setRules(List.of(new Role.PolicyRule.Builder()
                .apiGroups("*")
                .resources("*")
                .nonResourceURLs("*")
                .verbs("*")
                .build()));
        when(roleService.listDependenciesFlux(anySet())).thenReturn(Flux.just(role));
        createMemo("admin-memo");

        webClient
                .get()
                .uri(CONSOLE_API + "/garden/memos")
                .exchange()
                .expectStatus()
                .isOk();

        webClient
                .put()
                .uri(CONSOLE_API + "/garden/memos/admin-memo")
                .bodyValue(memo("admin-memo"))
                .exchange()
                .expectStatus()
                .isOk();

        webClient
                .get()
                .uri(CONSOLE_API + "/garden/profile")
                .exchange()
                .expectStatus()
                .isOk();
    }

    private void stubAnonymousRole(List<Role.PolicyRule> rules) {
        var role = new Role();
        role.setMetadata(new Metadata());
        role.getMetadata().setName("anonymous");
        role.setRules(rules);
        when(roleService.listDependenciesFlux(anySet())).thenReturn(Flux.just(role));
    }

    private static List<Role.PolicyRule> publicRules() {
        return List.of(
                new Role.PolicyRule.Builder()
                        .apiGroups("api.garden.halo.run")
                        .resources("memos", "bookmarks", "profile")
                        .verbs("get", "list")
                        .build(),
                new Role.PolicyRule.Builder()
                        .apiGroups("api.garden.halo.run")
                        .resources("memos/reactions")
                        .verbs("create")
                        .build(),
                new Role.PolicyRule.Builder()
                        .nonResourceURLs("/apis/api.garden.halo.run/v1alpha1/tools/llm-probe")
                        .verbs("create")
                        .build());
    }

    private void createMemo(String name) {
        client.create(memo(name)).block();
    }

    private static GardenMemo memo(String name) {
        var memo = new GardenMemo();
        memo.setMetadata(new Metadata());
        memo.getMetadata().setName(name);
        var spec = new GardenMemo.Spec();
        spec.setContent("Security integration memo");
        spec.setTags(List.of("garden"));
        spec.setImages(List.of());
        spec.setPublishedAt(Instant.parse("2030-01-01T00:00:00Z"));
        memo.setSpec(spec);
        return memo;
    }
}
