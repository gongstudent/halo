package run.halo.app.security.device;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.Device;

/**
 * No-op implementation of {@link DeviceService}.
 *
 * <p>Device tracking was removed from this single-author blog, but the {@code DeviceService} contract is part of the
 * plugin-facing API and is still injected by {@code UserServiceImpl}, {@code UserReconciler} and
 * {@code LoginHandlerEnhancerImpl}, so this bean keeps those dependencies satisfied without storing anything.
 *
 * @author guqing
 * @since 2.17.0
 */
@Component
public class NoopDeviceService implements DeviceService {

    @Override
    public Mono<Void> loginSuccess(ServerWebExchange exchange, Authentication successfullAuthentication) {
        return Mono.empty();
    }

    @Override
    public Mono<Void> changeSessionId(ServerWebExchange exchange) {
        return Mono.empty();
    }

    @Override
    public Mono<Void> revoke(String principalName, String deviceId) {
        return Mono.empty();
    }

    @Override
    public Mono<Void> revoke(String username) {
        return Mono.empty();
    }

    @Override
    public Mono<Device> resolveCurrentDevice(ServerWebExchange exchange) {
        return Mono.empty();
    }
}
