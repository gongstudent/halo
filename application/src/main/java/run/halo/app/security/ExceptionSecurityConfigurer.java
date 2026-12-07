package run.halo.app.security;

import static org.springframework.security.web.server.util.matcher.ServerWebExchangeMatchers.anyExchange;
import static org.springframework.security.web.server.util.matcher.ServerWebExchangeMatchers.pathMatchers;

import java.util.ArrayList;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.oauth2.server.resource.web.access.server.BearerTokenServerAccessDeniedHandler;
import org.springframework.security.oauth2.server.resource.web.server.authentication.ServerBearerTokenAuthenticationConverter;
import org.springframework.security.web.server.authentication.AuthenticationConverterServerWebExchangeMatcher;
import org.springframework.security.web.server.authorization.HttpStatusServerAccessDeniedHandler;
import org.springframework.security.web.server.authorization.ServerWebExchangeDelegatingServerAccessDeniedHandler;
import org.springframework.security.web.server.savedrequest.ServerRequestCache;
import org.springframework.stereotype.Component;
import run.halo.app.security.authentication.SecurityConfigurer;

@Component
@Order(0)
public class ExceptionSecurityConfigurer implements SecurityConfigurer {

    private final ServerRequestCache serverRequestCache;

    public ExceptionSecurityConfigurer(ServerRequestCache serverRequestCache) {
        this.serverRequestCache = serverRequestCache;
    }

    @Override
    public void configure(ServerHttpSecurity http) {
        http.exceptionHandling(exception -> {
            var accessDeniedHandlers =
                    new ArrayList<ServerWebExchangeDelegatingServerAccessDeniedHandler.DelegateEntry>(3);
            accessDeniedHandlers.add(new ServerWebExchangeDelegatingServerAccessDeniedHandler.DelegateEntry(
                    new AuthenticationConverterServerWebExchangeMatcher(new ServerBearerTokenAuthenticationConverter()),
                    new BearerTokenServerAccessDeniedHandler()));
            accessDeniedHandlers.add(new ServerWebExchangeDelegatingServerAccessDeniedHandler.DelegateEntry(
                    pathMatchers(HttpMethod.GET, "/login"), new RedirectAccessDeniedHandler("/console")));
            accessDeniedHandlers.add(new ServerWebExchangeDelegatingServerAccessDeniedHandler.DelegateEntry(
                    anyExchange(), new HttpStatusServerAccessDeniedHandler(HttpStatus.FORBIDDEN)));

            exception
                    .authenticationEntryPoint(new DefaultServerAuthenticationEntryPoint(serverRequestCache))
                    .accessDeniedHandler(
                            new ServerWebExchangeDelegatingServerAccessDeniedHandler(accessDeniedHandlers));
        });
    }
}
