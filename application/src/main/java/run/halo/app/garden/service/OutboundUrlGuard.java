package run.halo.app.garden.service;

import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.netty.http.client.HttpClient;

/** Resolves outbound user-controlled URLs once and pins Netty connections to the validated addresses. */
@Component
public class OutboundUrlGuard {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Set<String> BLOCKED_HOST_SUFFIXES = Set.of("local", "localhost", "internal");

    /** Validates a public HTTP(S) target, including every DNS answer. */
    public Mono<URI> validate(URI uri) {
        return validateAndResolve(uri).map(ResolvedTarget::uri);
    }

    /** Validates a public HTTP(S) target and returns the exact addresses that must be pinned. */
    public Mono<ResolvedTarget> validateAndResolve(URI uri) {
        if (uri == null
                || !StringUtils.hasText(uri.getScheme())
                || !StringUtils.hasText(uri.getHost())
                || uri.getRawUserInfo() != null) {
            return blocked("Only absolute HTTP(S) URLs with a host are allowed.");
        }
        var scheme = uri.getScheme().toLowerCase(java.util.Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) {
            return blocked("Only HTTP and HTTPS URLs are allowed.");
        }
        var host = normalizeHost(uri.getHost());
        if (isBlockedHost(host)) {
            return blocked("The URL host is not allowed.");
        }
        return resolve(host)
                .map(addresses -> {
                    if (addresses.isEmpty() || addresses.stream().anyMatch(OutboundUrlGuard::isBlocked)) {
                        throw blockedException("The URL resolves to a private or special-use address.");
                    }
                    return new ResolvedTarget(uri, addresses);
                })
                .onErrorMap(error -> error instanceof ResponseStatusException
                        ? error
                        : blockedException("The URL host could not be resolved."));
    }

    /** Creates a client that cannot follow redirects and only connects to pinned HTTP client addresses. */
    public WebClient pinnedWebClient(InetAddress address, Duration responseTimeout, int maxInMemorySize) {
        var httpClient = HttpClient.create()
                .option(io.netty.channel.ChannelOption.CONNECT_TIMEOUT_MILLIS, (int) CONNECT_TIMEOUT.toMillis())
                .followRedirect(false)
                .responseTimeout(responseTimeout)
                .compress(false)
                .resolvedAddressesSelector((config, resolvedAddresses) -> {
                    var port = resolvedAddresses.stream()
                            .filter(InetSocketAddress.class::isInstance)
                            .map(InetSocketAddress.class::cast)
                            .map(InetSocketAddress::getPort)
                            .findFirst()
                            .orElse(443);
                    return List.of(new InetSocketAddress(address, port));
                });
        return WebClient.builder()
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .codecs(configurer -> configurer.defaultCodecs().maxInMemorySize(maxInMemorySize))
                .build();
    }

    /** Resolves the host on the bounded-elastic scheduler. */
    public Mono<List<InetAddress>> resolve(String host) {
        return Mono.fromCallable(() -> List.of(InetAddress.getAllByName(host)))
                .subscribeOn(Schedulers.boundedElastic())
                .onErrorMap(error -> blockedException("The URL host could not be resolved."));
    }

    public static String normalizeHost(String host) {
        var normalized = host == null ? "" : host.trim().toLowerCase(java.util.Locale.ROOT);
        if (normalized.startsWith("[") && normalized.endsWith("]")) {
            normalized = normalized.substring(1, normalized.length() - 1);
        }
        while (normalized.endsWith(".")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized;
    }

    public static boolean isBlockedHost(String host) {
        for (var suffix : BLOCKED_HOST_SUFFIXES) {
            if (host.equals(suffix) || host.endsWith("." + suffix)) {
                return true;
            }
        }
        return false;
    }

    static boolean isBlocked(InetAddress address) {
        return address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()
                || isSpecialUseIpv4(address)
                || isUniqueLocalIpv6(address);
    }

    private static boolean isSpecialUseIpv4(InetAddress address) {
        if (!(address instanceof Inet4Address inet4Address)) {
            return false;
        }
        var bytes = inet4Address.getAddress();
        var first = Byte.toUnsignedInt(bytes[0]);
        var second = Byte.toUnsignedInt(bytes[1]);
        return first == 0 || (first == 100 && second >= 64 && second <= 127) || first >= 240;
    }

    private static boolean isUniqueLocalIpv6(InetAddress address) {
        return address instanceof Inet6Address inet6Address && (inet6Address.getAddress()[0] & 0xfe) == 0xfc;
    }

    private static <T> Mono<T> blocked(String reason) {
        return Mono.error(blockedException(reason));
    }

    private static ResponseStatusException blockedException(String reason) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }

    public record ResolvedTarget(URI uri, List<InetAddress> addresses) {}
}
