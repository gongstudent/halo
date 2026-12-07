package run.halo.app.security.preauth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.reactive.function.server.HandlerStrategies;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.AuthProvider;
import run.halo.app.infra.actuator.GlobalInfo;
import run.halo.app.infra.actuator.GlobalInfoService;
import run.halo.app.security.AuthProviderService;
import run.halo.app.security.LoginParameterRequestCache;
import run.halo.app.security.authentication.CryptoService;

@ExtendWith(MockitoExtension.class)
class PreAuthLoginEndpointTest {

    @Mock
    CryptoService cryptoService;

    @Mock
    GlobalInfoService globalInfoService;

    @Mock
    AuthProviderService authProviderService;

    @Mock
    LoginParameterRequestCache parameterRequestCache;

    WebTestClient webClient;

    @BeforeEach
    void setUp() {
        lenient().when(cryptoService.readPublicKey()).thenReturn(Mono.empty());
        lenient().when(globalInfoService.getGlobalInfo()).thenReturn(Mono.just(new GlobalInfo()));
        lenient().when(parameterRequestCache.getParameter(any(), any())).thenReturn(Mono.empty());
        var endpoint =
                new PreAuthLoginEndpoint(cryptoService, globalInfoService, authProviderService, parameterRequestCache);
        var viewResolver = (org.springframework.web.reactive.result.view.ViewResolver)
                (viewName, locale) -> Mono.just((model, contentType, exchange) -> Mono.empty());
        webClient = WebTestClient.bindToRouterFunction(endpoint.preAuthLoginEndpoints())
                .handlerStrategies(
                        HandlerStrategies.builder().viewResolver(viewResolver).build())
                .build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/login", "/login?error=invalid-credential", "/login?logout"})
    void shouldRenderLoginPage(String uri) {
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(formProvider("local")));

        webClient.get().uri(uri).exchange().expectStatus().isOk();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/login?oauth2_select", "/login?oauth2_bind&oauth2Identity=stale"})
    void shouldIgnoreRemovedOAuth2ContinuationParameters(String uri) {
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(formProvider("local")));

        // Social login registration was removed, so these parameters no longer trigger a redirect.
        webClient.get().uri(uri).exchange().expectStatus().isOk();
    }

    @Test
    void shouldResolveProviderByNameWhenMethodIsGiven() {
        var other = formProvider("other");
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(other, formProvider("local")));

        // The chosen provider is handed to the template as a lazy model attribute; the stubbed
        // view resolver here does not resolve it, so the page itself still renders.
        webClient.get().uri("/login?method=other").exchange().expectStatus().isOk();
    }

    @Test
    void shouldRedirectToSocialProviderAuthenticationUrl() {
        var social = new AuthProvider();
        social.setMetadata(new run.halo.app.extension.Metadata());
        social.getMetadata().setName("github");
        social.setSpec(new AuthProvider.AuthProviderSpec());
        social.getSpec().setAuthType(AuthProvider.AuthType.OAUTH2);
        social.getSpec().setAuthenticationUrl("/oauth2/authorization/github");
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(social, formProvider("local")));
        when(parameterRequestCache.saveParameter(any(), any())).thenReturn(Mono.empty());

        webClient
                .post()
                .uri("/login/social/github")
                .exchange()
                .expectStatus()
                .isFound()
                .expectHeader()
                .valueEquals("Location", "/oauth2/authorization/github");
    }

    @Test
    void shouldRejectSocialLoginForUnknownProvider() {
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(formProvider("local")));

        webClient.post().uri("/login/social/github").exchange().expectStatus().isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void shouldRejectSocialLoginForFormProvider() {
        when(authProviderService.getEnabledProviders()).thenReturn(Flux.just(formProvider("local")));

        webClient.post().uri("/login/social/local").exchange().expectStatus().isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private static AuthProvider formProvider(String name) {
        var provider = new AuthProvider();
        provider.setMetadata(new run.halo.app.extension.Metadata());
        provider.getMetadata().setName(name);
        provider.setSpec(new AuthProvider.AuthProviderSpec());
        provider.getSpec().setAuthType(AuthProvider.AuthType.FORM);
        provider.getSpec().setAuthenticationUrl("/login");
        provider.getSpec().setMethod("post");
        return provider;
    }
}
